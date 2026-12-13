import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileDown,
  Filter,
  History,
  KeyRound,
  LogOut,
  Map as MapIcon,
  MapPin,
  MessageSquare,
  RefreshCw,
  Search,
  Settings,
  ThumbsUp,
  XCircle,
} from 'lucide-react';
import { getUser, hasRole, logout, switchAccount } from '../auth/authService';
import { departmentApi } from './departmentApi';
import {
  WORKFLOW_STAGES,
  getWorkflowStageMeta,
  mapBackendStatusToStage,
  resolveBackendStatusForStage,
  type WorkflowStageKey,
} from './statusWorkflow';
import type {
  DepartmentResponse,
  IssueResponse,
  ModerationStatus,
  NotificationResponse,
  StatusResponse,
  TerritoryResponse,
  UserProfileResponse,
} from './types';
import {
  formatDateTime,
  formatRelativeTime,
  isIssueWithinDateRange,
  toLocalDateInputValue,
} from './utils';
import { IssueMapView } from './components/IssueMapView';
import { NotificationCenter, type PopupAlert } from './components/NotificationCenter';
import { IssueDetailModal } from './components/IssueDetailModal';
import { ProblemHistoryView } from './components/ProblemHistoryView';
import { DepartmentProfileModal } from './components/DepartmentProfileModal';
import { generateDepartmentReportPdf } from './departmentReportPdf';

type DashboardTab = 'LATEST' | 'MAP' | 'HISTORY';
type IssueScope = 'DEPARTMENT' | 'ALL';

const SEEN_ISSUES_STORAGE_PREFIX = 'civicpulse_dept_seen_issues_';
const POLL_INTERVAL_MS = 15000;

export const DepartmentDashboard: React.FC = () => {
  const claims = getUser();
  const isAdmin = hasRole('ADMIN');

  const [profile, setProfile] = useState<UserProfileResponse | null>(null);
  const [departments, setDepartments] = useState<DepartmentResponse[]>([]);
  const [territories, setTerritories] = useState<TerritoryResponse[]>([]);
  const [statuses, setStatuses] = useState<StatusResponse[]>([]);
  const [issues, setIssues] = useState<IssueResponse[]>([]);
  const [moderationMap, setModerationMap] = useState<Record<number, ModerationStatus>>({});
  const [notifications, setNotifications] = useState<NotificationResponse[]>([]);
  const [popupAlerts, setPopupAlerts] = useState<PopupAlert[]>([]);

  const [activeTab, setActiveTab] = useState<DashboardTab>('LATEST');
  const [issueScope, setIssueScope] = useState<IssueScope>('DEPARTMENT');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [stageFilter, setStageFilter] = useState<'ALL' | WorkflowStageKey>('ALL');
  const [decisionFilter, setDecisionFilter] = useState<'ALL' | ModerationStatus>('ALL');

  const [selectedIssue, setSelectedIssue] = useState<IssueResponse | null>(null);
  const [mapFocusIssueId, setMapFocusIssueId] = useState<number | null>(null);
  const [showProfileModal, setShowProfileModal] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [downloadingReport, setDownloadingReport] = useState(false);
  const [launchingPasswordChange, setLaunchingPasswordChange] = useState(false);
  const [showPasswordChangeNotice, setShowPasswordChangeNotice] = useState(false);
  const [errorBanner, setErrorBanner] = useState('');
  const [toastFeedback, setToastFeedback] = useState('');
  const [busyIssueId, setBusyIssueId] = useState<number | null>(null);

  const seenIssueIdsRef = useRef<Set<number>>(new Set());
  const seenNotifIdsRef = useRef<Set<number>>(new Set());
  const initialLoadDoneRef = useRef(false);

  // Resolve active department from JWT claims or loaded departments list
  const activeDepartment = useMemo(() => {
    if (claims?.departmentId) {
      const byId = departments.find((d) => d.departmentId === claims.departmentId);
      if (byId) return byId;
    }
    const targetName = (claims?.departmentName || profile?.fullName || '').trim().toLowerCase();
    if (targetName) {
      const byName = departments.find((d) => d.departmentName.trim().toLowerCase() === targetName);
      if (byName) return byName;
    }
    const targetEmail = (profile?.email || claims?.sub || '').trim().toLowerCase();
    if (targetEmail) {
      const byEmail = departments.find((d) => (d.email || '').trim().toLowerCase() === targetEmail);
      if (byEmail) return byEmail;
    }
    return null;
  }, [claims, departments, profile]);

  const activeDepartmentId = claims?.departmentId ?? activeDepartment?.departmentId ?? null;
  const displayName =
    activeDepartment?.departmentName ||
    claims?.departmentName ||
    profile?.fullName ||
    claims?.fullName ||
    'Department';

  const pushPopupAlert = useCallback((alert: PopupAlert) => {
    setPopupAlerts((prev) => {
      if (prev.some((p) => p.id === alert.id)) return prev;
      return [alert, ...prev].slice(0, 5);
    });
  }, []);

  const dismissPopupAlert = useCallback((id: string) => {
    setPopupAlerts((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const fetchModerationsForIssues = useCallback(async (issueList: IssueResponse[]) => {
    if (issueList.length === 0) return;
    const results = await Promise.allSettled(
      issueList.map(async (issue) => ({
        issueId: issue.issueId,
        mod: await departmentApi.getModeration(issue.issueId),
      }))
    );

    const nextMap: Record<number, ModerationStatus> = {};
    results.forEach((res) => {
      if (res.status === 'fulfilled' && res.value.mod) {
        nextMap[res.value.issueId] = res.value.mod.textModerationStatus;
      }
    });

    setModerationMap((prev) => ({ ...prev, ...nextMap }));
  }, []);

  const syncSeenIssuesAndAlerts = useCallback(
    (fetchedIssues: IssueResponse[], fetchedNotifications: NotificationResponse[]) => {
      const storageKey = `${SEEN_ISSUES_STORAGE_PREFIX}${activeDepartmentId || 'default'}`;

      if (!initialLoadDoneRef.current) {
        try {
          const savedRaw = localStorage.getItem(storageKey);
          if (savedRaw) {
            const parsed = JSON.parse(savedRaw) as number[];
            parsed.forEach((id) => seenIssueIdsRef.current.add(id));
          } else {
            // First session ever: seed existing issues so we don't flood,
            // EXCEPT pop up the newest pending issue if reported within last 24h
            fetchedIssues.forEach((i) => seenIssueIdsRef.current.add(i.issueId));
            const newestPending = fetchedIssues.find(
              (i) => mapBackendStatusToStage(i.statusName) === 'PENDING'
            );
            if (newestPending) {
              pushPopupAlert({
                id: `issue-${newestPending.issueId}`,
                title: `Latest Pending Report: ${newestPending.title}`,
                message: `Reported by ${newestPending.userFullName || 'Citizen'}`,
                issueId: newestPending.issueId,
                severity: newestPending.severity,
                location: newestPending.locationPoint || newestPending.territoryName,
                createdAt: newestPending.createdAt,
              });
            }
          }
        } catch {
          fetchedIssues.forEach((i) => seenIssueIdsRef.current.add(i.issueId));
        }

        // Surface unread backend notifications on initial load
        fetchedNotifications
          .filter((n) => !n.isRead)
          .slice(0, 2)
          .forEach((n) => {
            seenNotifIdsRef.current.add(n.notificationId);
            pushPopupAlert({
              id: `notif-${n.notificationId}`,
              title: n.title,
              message: n.message,
              issueId: n.issueId,
              createdAt: n.createdAt,
              backendNotificationId: n.notificationId,
            });
          });

        try {
          localStorage.setItem(
            storageKey,
            JSON.stringify(Array.from(seenIssueIdsRef.current).slice(-500))
          );
        } catch {
          // Ignore storage quota errors
        }
        initialLoadDoneRef.current = true;
        return;
      }

      // Subsequent polls: detect newly reported issues & unread notifications
      let changed = false;
      fetchedIssues.forEach((issue) => {
        if (!seenIssueIdsRef.current.has(issue.issueId)) {
          seenIssueIdsRef.current.add(issue.issueId);
          changed = true;
          pushPopupAlert({
            id: `issue-${issue.issueId}`,
            title: `New Problem Reported: ${issue.title}`,
            message: `Submitted by ${issue.userFullName || 'Citizen'}`,
            issueId: issue.issueId,
            severity: issue.severity,
            location: issue.locationPoint || issue.territoryName,
            createdAt: issue.createdAt,
          });
        }
      });

      if (changed) {
        try {
          localStorage.setItem(
            storageKey,
            JSON.stringify(Array.from(seenIssueIdsRef.current).slice(-500))
          );
        } catch {
          // Ignore storage errors
        }
      }

      fetchedNotifications
        .filter((n) => !n.isRead && !seenNotifIdsRef.current.has(n.notificationId))
        .forEach((n) => {
          seenNotifIdsRef.current.add(n.notificationId);
          pushPopupAlert({
            id: `notif-${n.notificationId}`,
            title: n.title,
            message: n.message,
            issueId: n.issueId,
            createdAt: n.createdAt,
            backendNotificationId: n.notificationId,
          });
        });
    },
    [activeDepartmentId, pushPopupAlert]
  );

  const loadDashboardData = useCallback(
    async (isBackgroundPoll = false) => {
      try {
        if (!isBackgroundPoll) {
          Promise.resolve().then(() => setErrorBanner(''));
        }

        const [profileRes, deptsRes, terrRes, statusesRes, notifRes] = await Promise.allSettled([
          departmentApi.getCurrentProfile(),
          departmentApi.getDepartments(),
          departmentApi.getTerritories(),
          departmentApi.getStatuses(),
          departmentApi.getNotifications(),
        ]);

        const loadedProfile = profileRes.status === 'fulfilled' ? profileRes.value : null;
        const loadedDepts = deptsRes.status === 'fulfilled' ? deptsRes.value : [];
        const loadedNotifications = notifRes.status === 'fulfilled' ? notifRes.value : [];

        if (loadedProfile) setProfile(loadedProfile);
        if (deptsRes.status === 'fulfilled') setDepartments(loadedDepts);
        if (terrRes.status === 'fulfilled') setTerritories(terrRes.value);
        if (statusesRes.status === 'fulfilled') setStatuses(statusesRes.value);
        if (notifRes.status === 'fulfilled') setNotifications(loadedNotifications);

        // Determine departmentId for issue query
        let deptIdForQuery: number | undefined =
          issueScope === 'ALL' ? undefined : claims?.departmentId;

        if (issueScope === 'DEPARTMENT' && !deptIdForQuery && loadedDepts.length > 0) {
          const targetName = (claims?.departmentName || loadedProfile?.fullName || '')
            .trim()
            .toLowerCase();
          const matched = loadedDepts.find(
            (d) =>
              d.departmentName.trim().toLowerCase() === targetName ||
              (d.email || '').trim().toLowerCase() ===
                (loadedProfile?.email || claims?.sub || '').trim().toLowerCase()
          );
          if (matched) {
            deptIdForQuery = matched.departmentId;
          }
        }

        const issuesPage = await departmentApi.getIssues({
          departmentId: deptIdForQuery,
          size: 200,
          sortBy: 'createdAt',
          sortDir: 'desc',
        });

        const fetchedIssues = issuesPage.content || [];
        setIssues(fetchedIssues);
        void fetchModerationsForIssues(fetchedIssues);
        syncSeenIssuesAndAlerts(fetchedIssues, loadedNotifications);
      } catch (err) {
        if (!isBackgroundPoll) {
          setErrorBanner(
            err instanceof Error ? err.message : 'Failed to load department dashboard data'
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [
      claims?.departmentId,
      claims?.departmentName,
      claims?.sub,
      fetchModerationsForIssues,
      issueScope,
      syncSeenIssuesAndAlerts,
    ]
  );

  const handleChangePassword = async () => {
    if (launchingPasswordChange) return;
    setErrorBanner('');
    setLaunchingPasswordChange(true);
    try {
      const res = await departmentApi.launchChangePassword();
      if (!res?.launchUrl) {
        throw new Error('Backend did not return a password change URL.');
      }
      window.open(res.launchUrl, '_blank', 'noopener,noreferrer');
      setShowProfileModal(false);
      setShowPasswordChangeNotice(true);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Unable to open hosted password change page.'
      );
    } finally {
      setLaunchingPasswordChange(false);
    }
  };

  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      void loadDashboardData(false);
    }, 0);
    const pollTimer = window.setInterval(() => {
      void loadDashboardData(true);
    }, POLL_INTERVAL_MS);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(pollTimer);
    };
  }, [loadDashboardData]);

  useEffect(() => {
    if (!toastFeedback) return;
    const t = window.setTimeout(() => setToastFeedback(''), 4000);
    return () => window.clearTimeout(t);
  }, [toastFeedback]);

  // Filtered issues by search name, date range, workflow stage, and moderation decision
  const filteredIssues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return issues.filter((issue) => {
      if (q) {
        const titleMatch = issue.title.toLowerCase().includes(q);
        const descMatch = issue.description.toLowerCase().includes(q);
        const locMatch = (issue.locationPoint || '').toLowerCase().includes(q);
        if (!titleMatch && !descMatch && !locMatch) return false;
      }

      if (!isIssueWithinDateRange(issue.createdAt, dateFrom, dateTo)) {
        return false;
      }

      if (stageFilter !== 'ALL') {
        if (mapBackendStatusToStage(issue.statusName) !== stageFilter) {
          return false;
        }
      }

      if (decisionFilter !== 'ALL') {
        const mod = moderationMap[issue.issueId] || 'PENDING';
        if (mod !== decisionFilter) return false;
      }

      return true;
    });
  }, [issues, searchQuery, dateFrom, dateTo, stageFilter, decisionFilter, moderationMap]);

  // KPI counts across all loaded department issues
  const stageCounts = useMemo(() => {
    const counts: Record<WorkflowStageKey, number> = {
      PENDING: 0,
      IDENTIFYING: 0,
      SOLVING: 0,
      DONE: 0,
    };
    issues.forEach((i) => {
      const key = mapBackendStatusToStage(i.statusName);
      counts[key] += 1;
    });
    return counts;
  }, [issues]);

  const handleQuickStageUpdate = async (issue: IssueResponse, stageKey: WorkflowStageKey) => {
    if (stageKey === 'DONE') {
      // Open modal so official can enter resolution summary (required by ResolutionService)
      setSelectedIssue(issue);
      return;
    }

    const matchedStatus = resolveBackendStatusForStage(stageKey, statuses);
    if (!matchedStatus) {
      if (stageKey === 'IDENTIFYING' && (issue.departmentId || activeDepartmentId)) {
        try {
          setBusyIssueId(issue.issueId);
          await departmentApi.createAssignment(
            issue.issueId,
            issue.departmentId || (activeDepartmentId as number)
          );
          const updated = await departmentApi.getIssueById(issue.issueId);
          setIssues((prev) => prev.map((it) => (it.issueId === updated.issueId ? updated : it)));
          setToastFeedback(`Moved "${issue.title}" to Identifying.`);
        } catch (err) {
          setErrorBanner(err instanceof Error ? err.message : 'Failed to update status');
        } finally {
          setBusyIssueId(null);
        }
        return;
      }
      setSelectedIssue(issue);
      return;
    }

    try {
      setBusyIssueId(issue.issueId);
      const updated = await departmentApi.updateIssue(issue.issueId, {
        statusId: matchedStatus.statusId,
      });
      setIssues((prev) => prev.map((it) => (it.issueId === updated.issueId ? updated : it)));
      setToastFeedback(`Updated "${issue.title}" to ${getWorkflowStageMeta(stageKey).label}.`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to update issue status');
    } finally {
      setBusyIssueId(null);
    }
  };

  const handleQuickModeration = async (
    issue: IssueResponse,
    decision: 'APPROVED' | 'REJECTED'
  ) => {
    try {
      setBusyIssueId(issue.issueId);
      await departmentApi.setModerationStatus(issue.issueId, decision);
      setModerationMap((prev) => ({ ...prev, [issue.issueId]: decision }));

      if (decision === 'APPROVED' && mapBackendStatusToStage(issue.statusName) === 'PENDING') {
        const identifyingStatus = resolveBackendStatusForStage('IDENTIFYING', statuses);
        if (identifyingStatus) {
          const updated = await departmentApi.updateIssue(issue.issueId, {
            statusId: identifyingStatus.statusId,
          });
          setIssues((prev) => prev.map((it) => (it.issueId === updated.issueId ? updated : it)));
        }
      }

      setToastFeedback(
        decision === 'APPROVED'
          ? `Accepted report "${issue.title}".`
          : `Rejected report "${issue.title}".`
      );
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to update decision');
    } finally {
      setBusyIssueId(null);
    }
  };

  const handleOpenIssueById = useCallback(
    async (issueId: number) => {
      const existing = issues.find((i) => i.issueId === issueId);
      if (existing) {
        setSelectedIssue(existing);
        return;
      }
      try {
        const fetched = await departmentApi.getIssueById(issueId);
        setSelectedIssue(fetched);
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : `Could not open issue #${issueId}`);
      }
    },
    [issues]
  );

  const handleMarkNotificationRead = async (notificationId: number) => {
    try {
      await departmentApi.markNotificationRead(notificationId);
      setNotifications((prev) =>
        prev.map((n) => (n.notificationId === notificationId ? { ...n, isRead: true } : n))
      );
    } catch {
      // Ignore transient read errors
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await departmentApi.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch {
      // Ignore transient read errors
    }
  };

  const applyDatePreset = (preset: 'ALL' | 'TODAY' | 'WEEK' | 'MONTH') => {
    const today = new Date();
    const todayStr = toLocalDateInputValue(today);
    if (preset === 'ALL') {
      setDateFrom('');
      setDateTo('');
      return;
    }
    if (preset === 'TODAY') {
      setDateFrom(todayStr);
      setDateTo(todayStr);
      return;
    }
    const start = new Date(today);
    start.setDate(today.getDate() - (preset === 'WEEK' ? 6 : 29));
    setDateFrom(toLocalDateInputValue(start));
    setDateTo(todayStr);
  };

  const clearAllFilters = () => {
    setSearchQuery('');
    setDateFrom('');
    setDateTo('');
    setStageFilter('ALL');
    setDecisionFilter('ALL');
  };

  const handleDownloadReport = async () => {
    if (downloadingReport) return;
    setDownloadingReport(true);
    setErrorBanner('');

    try {
      if (!activeDepartmentId) {
        throw new Error('Unable to identify the logged-in department. Please refresh and try again.');
      }

      let reportIssues: IssueResponse[];
      let reportModerationMap: Record<number, ModerationStatus>;

      if (issueScope === 'DEPARTMENT' && !errorBanner) {
        reportIssues = issues.filter(
          (issue) => issue.departmentId == null || issue.departmentId === activeDepartmentId
        );
        reportModerationMap = moderationMap;
      } else {
        const issuesPage = await departmentApi.getIssues({
          departmentId: activeDepartmentId,
          size: 200,
          sortBy: 'createdAt',
          sortDir: 'desc',
        });
        reportIssues = issuesPage.content;
        const modResults = await Promise.allSettled(
          reportIssues.map(async (issue) => ({
            issueId: issue.issueId,
            mod: await departmentApi.getModeration(issue.issueId),
          }))
        );
        reportModerationMap = {};
        modResults.forEach((res) => {
          if (res.status === 'fulfilled' && res.value.mod) {
            reportModerationMap[res.value.issueId] = res.value.mod.textModerationStatus;
          }
        });
      }

      generateDepartmentReportPdf({
        departmentName: displayName,
        territoryName: activeDepartment?.territoryName || profile?.territoryName || null,
        issues: reportIssues,
        moderationMap: reportModerationMap,
      });
      setToastFeedback('Department PDF report downloaded.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate department PDF report.';
      setErrorBanner(msg);
    } finally {
      setDownloadingReport(false);
    }
  };

  return (
    <div className="portal-shell">
      <header className="portal-header">
        <div className="portal-brand">
          <div className="portal-logo" aria-hidden="true">
            {profile?.profileImage ? (
              <img src={profile.profileImage} alt={displayName} className="dept-avatar-img" />
            ) : (
              <Building2 size={22} />
            )}
          </div>
          <div>
            <div className="portal-title">CivicPulse Department Portal</div>
            <div className="portal-subtitle">
              {displayName}
              {(activeDepartment?.territoryName || profile?.territoryName) && (
                <span className="header-territory-pill">
                  {activeDepartment?.territoryName || profile?.territoryName}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="portal-actions">
          <NotificationCenter
            notifications={notifications}
            popupAlerts={popupAlerts}
            onDismissPopup={dismissPopupAlert}
            onMarkRead={handleMarkNotificationRead}
            onMarkAllRead={handleMarkAllRead}
            onOpenIssueById={(id) => void handleOpenIssueById(id)}
            recentIssues={issues}
          />

          <button
            type="button"
            className="btn-secondary"
            onClick={() => void handleDownloadReport()}
            disabled={loading || downloadingReport}
          >
            <FileDown size={15} aria-hidden="true" />
            <span>{downloadingReport ? 'Generating PDF...' : 'Download Report (PDF)'}</span>
          </button>

          <button
            type="button"
            className="btn-secondary"
            onClick={() => setShowProfileModal(true)}
          >
            <Settings size={15} aria-hidden="true" />
            <span>Edit Department Details</span>
          </button>

          {!isAdmin && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => void handleChangePassword()}
              disabled={launchingPasswordChange}
            >
              <KeyRound size={15} aria-hidden="true" />
              <span>{launchingPasswordChange ? 'Opening...' : 'Change Password'}</span>
            </button>
          )}

          <button type="button" onClick={() => void switchAccount()} className="btn-secondary">
            <RefreshCw size={15} aria-hidden="true" />
            <span>Switch Account</span>
          </button>

          <button type="button" onClick={logout} className="btn-danger">
            <LogOut size={15} aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      <main className="dashboard-main">
        {errorBanner && (
          <div className="alert-banner alert-error" role="alert">
            <span>{errorBanner}</span>
            <button type="button" className="btn-text-sm" onClick={() => setErrorBanner('')}>
              Dismiss
            </button>
          </div>
        )}

        {toastFeedback && (
          <div className="alert-banner alert-success" role="status">
            <span>{toastFeedback}</span>
          </div>
        )}

        {/* KPI Summary Cards */}
        <section className="kpi-grid" aria-label="Problem status summary">
          <button
            type="button"
            className={`kpi-card ${stageFilter === 'ALL' ? 'active' : ''}`}
            onClick={() => setStageFilter('ALL')}
          >
            <span className="kpi-label">Total Reports</span>
            <strong className="kpi-value">{issues.length}</strong>
            <span className="kpi-sub">Click to show all</span>
          </button>

          {WORKFLOW_STAGES.map((stage) => (
            <button
              key={stage.key}
              type="button"
              className={`kpi-card kpi-${stage.key.toLowerCase()} ${
                stageFilter === stage.key ? 'active' : ''
              }`}
              onClick={() => setStageFilter(stage.key)}
            >
              <span className="kpi-label">
                {stage.stepNumber}. {stage.label}
              </span>
              <strong className="kpi-value">{stageCounts[stage.key]}</strong>
              <span className="kpi-sub">{stage.shortLabel} stage</span>
            </button>
          ))}
        </section>

        {/* Primary Navigation Tabs + Live Refresh */}
        <div className="dashboard-tabs-bar">
          <div className="dashboard-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'LATEST'}
              className={`dash-tab ${activeTab === 'LATEST' ? 'active' : ''}`}
              onClick={() => setActiveTab('LATEST')}
            >
              <ClipboardList size={16} />
              <span>Latest Problems ({filteredIssues.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'MAP'}
              className={`dash-tab ${activeTab === 'MAP' ? 'active' : ''}`}
              onClick={() => setActiveTab('MAP')}
            >
              <MapIcon size={16} />
              <span>Location Map</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'HISTORY'}
              className={`dash-tab ${activeTab === 'HISTORY' ? 'active' : ''}`}
              onClick={() => setActiveTab('HISTORY')}
            >
              <History size={16} />
              <span>Problem History</span>
            </button>
          </div>

          <div className="tabs-right-controls">
            <select
              aria-label="Report scope"
              className="scope-select"
              value={issueScope}
              onChange={(e) => {
                setLoading(true);
                setIssueScope(e.target.value as IssueScope);
              }}
            >
              <option value="DEPARTMENT">My Department Queue</option>
              <option value="ALL">All Portal Reports</option>
            </select>

            <button
              type="button"
              className="btn-secondary-sm"
              disabled={refreshing}
              onClick={() => {
                setRefreshing(true);
                void loadDashboardData(false);
              }}
            >
              <RefreshCw size={14} className={refreshing ? 'spin-icon' : ''} />
              <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* Search & Date Filter Toolbar */}
        <section className="filter-toolbar" aria-label="Search and filter problems">
          <div className="search-input-wrap">
            <Search size={16} className="search-icon" />
            <input
              type="search"
              placeholder="Search problems by problem name, description, or location..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="filter-controls-row">
            <div className="date-filter-group">
              <label htmlFor="date-from">
                <Calendar size={14} /> From
              </label>
              <input
                id="date-from"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
              />
              <label htmlFor="date-to">To</label>
              <input
                id="date-to"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
              />
            </div>

            <div className="preset-pills">
              <button type="button" onClick={() => applyDatePreset('ALL')}>
                All Dates
              </button>
              <button type="button" onClick={() => applyDatePreset('TODAY')}>
                Today
              </button>
              <button type="button" onClick={() => applyDatePreset('WEEK')}>
                7 Days
              </button>
              <button type="button" onClick={() => applyDatePreset('MONTH')}>
                30 Days
              </button>
            </div>

            <div className="select-filter-group">
              <Filter size={14} />
              <select
                aria-label="Filter by workflow status"
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value as 'ALL' | WorkflowStageKey)}
              >
                <option value="ALL">All Statuses</option>
                {WORKFLOW_STAGES.map((st) => (
                  <option key={st.key} value={st.key}>
                    {st.stepNumber}. {st.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by accept or reject decision"
                value={decisionFilter}
                onChange={(e) => setDecisionFilter(e.target.value as 'ALL' | ModerationStatus)}
              >
                <option value="ALL">All Decisions</option>
                <option value="PENDING">Pending Review</option>
                <option value="APPROVED">Accepted</option>
                <option value="REJECTED">Rejected</option>
              </select>

              {(searchQuery || dateFrom || dateTo || stageFilter !== 'ALL' || decisionFilter !== 'ALL') && (
                <button type="button" className="btn-text-sm" onClick={clearAllFilters}>
                  Reset
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Tab Content */}
        {loading ? (
          <div className="loading-card">
            <div className="auth-spinner" />
            <p>Loading department problems, statuses, and map coordinates...</p>
          </div>
        ) : activeTab === 'LATEST' ? (
          filteredIssues.length === 0 ? (
            <div className="empty-state-card">
              <ClipboardList size={34} />
              <h3>No problems found</h3>
              <p>
                {issues.length === 0
                  ? 'No citizen problem reports are currently assigned to your department.'
                  : 'Try adjusting your problem name search, date range, or status filters.'}
              </p>
            </div>
          ) : (
            <section className="issues-grid" aria-label="Latest problem reports">
              {filteredIssues.map((issue) => {
                const stageKey = mapBackendStatusToStage(issue.statusName);
                const stageMeta = getWorkflowStageMeta(stageKey);
                const modStatus = moderationMap[issue.issueId] || 'PENDING';
                const isBusy = busyIssueId === issue.issueId;

                return (
                  <article key={issue.issueId} className="issue-card">
                    <div className="issue-card-top">
                      <div className="issue-card-badges">
                        <span className="id-chip">#{issue.issueId}</span>
                        <span className={`sev-pill sev-${issue.severity.toLowerCase()}`}>
                          {issue.severity}
                        </span>
                        <span className={`stage-pill stage-${stageKey.toLowerCase()}`}>
                          {stageMeta.stepNumber}. {stageMeta.label}
                        </span>
                        <span className={`mod-pill mod-${modStatus.toLowerCase()}`}>
                          {modStatus === 'APPROVED'
                            ? 'Accepted'
                            : modStatus === 'REJECTED'
                              ? 'Rejected'
                              : modStatus === 'FLAGGED'
                                ? 'Flagged'
                                : 'Pending Review'}
                        </span>
                      </div>
                      <span className="issue-time" title={formatDateTime(issue.createdAt)}>
                        <Clock size={12} /> {formatRelativeTime(issue.createdAt)}
                      </span>
                    </div>

                    <h3 className="issue-card-title" onClick={() => setSelectedIssue(issue)}>
                      {issue.title}
                    </h3>
                    <p className="issue-card-desc">{issue.description}</p>

                    <div className="issue-card-meta">
                      <span>
                        <MapPin size={13} />{' '}
                        {issue.locationPoint ||
                          issue.territoryName ||
                          (issue.latitude !== null && issue.longitude !== null
                            ? `${issue.latitude.toFixed(4)}, ${issue.longitude.toFixed(4)}`
                            : 'No location')}
                      </span>
                      <span>
                        <ThumbsUp size={13} /> {issue.upvoteCount}
                      </span>
                      <span>
                        <MessageSquare size={13} /> {issue.commentCount}
                      </span>
                      <span>Reported by {issue.userFullName || 'Citizen'}</span>
                      <span>{formatDateTime(issue.createdAt)}</span>
                    </div>

                    {/* Inline 4-Stage Quick Status Strip */}
                    <div className="card-stage-strip" aria-label="Change problem status">
                      {WORKFLOW_STAGES.map((st) => (
                        <button
                          key={st.key}
                          type="button"
                          disabled={isBusy}
                          className={`mini-stage-btn ${stageKey === st.key ? 'active' : ''}`}
                          onClick={() => void handleQuickStageUpdate(issue, st.key)}
                        >
                          {st.stepNumber}. {st.shortLabel}
                        </button>
                      ))}
                    </div>

                    <div className="issue-card-actions">
                      <button
                        type="button"
                        className="btn-accept-sm"
                        disabled={isBusy || modStatus === 'APPROVED'}
                        onClick={() => void handleQuickModeration(issue, 'APPROVED')}
                      >
                        <CheckCircle2 size={14} />
                        <span>{modStatus === 'APPROVED' ? 'Accepted' : 'Accept'}</span>
                      </button>

                      <button
                        type="button"
                        className="btn-reject-sm"
                        disabled={isBusy || modStatus === 'REJECTED'}
                        onClick={() => void handleQuickModeration(issue, 'REJECTED')}
                      >
                        <XCircle size={14} />
                        <span>{modStatus === 'REJECTED' ? 'Rejected' : 'Reject'}</span>
                      </button>

                      <button
                        type="button"
                        className="btn-secondary-sm"
                        onClick={() => setSelectedIssue(issue)}
                      >
                        <ArrowRightLeft size={14} />
                        <span>Transfer / Details</span>
                      </button>

                      {issue.latitude !== null && issue.longitude !== null && (
                        <button
                          type="button"
                          className="btn-secondary-sm"
                          onClick={() => {
                            setMapFocusIssueId(issue.issueId);
                            setActiveTab('MAP');
                          }}
                        >
                          <MapPin size={14} />
                          <span>Map</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </section>
          )
        ) : activeTab === 'MAP' ? (
          <section className="map-workspace">
            <div className="map-workspace-main">
              <IssueMapView
                issues={filteredIssues}
                moderationMap={moderationMap}
                selectedIssueId={mapFocusIssueId}
                onSelectIssue={(issue) => setSelectedIssue(issue)}
                height="540px"
                emptyMessage="No geo-located problems match your current filters."
              />
            </div>

            <aside className="map-workspace-sidebar">
              <h3>Problems on Map ({filteredIssues.length})</h3>
              <div className="map-sidebar-list">
                {filteredIssues.map((issue) => {
                  const stageMeta = getWorkflowStageMeta(mapBackendStatusToStage(issue.statusName));
                  const hasCoords = issue.latitude !== null && issue.longitude !== null;
                  return (
                    <div
                      key={issue.issueId}
                      className={`map-sidebar-item ${
                        mapFocusIssueId === issue.issueId ? 'selected' : ''
                      }`}
                      onClick={() => {
                        setMapFocusIssueId(issue.issueId);
                        if (!hasCoords) {
                          setSelectedIssue(issue);
                        }
                      }}
                    >
                      <div className="map-sidebar-top">
                        <strong>#{issue.issueId} {issue.title}</strong>
                        <span className={`stage-pill stage-${stageMeta.key.toLowerCase()}`}>
                          {stageMeta.shortLabel}
                        </span>
                      </div>
                      <p>
                        <MapPin size={12} />{' '}
                        {issue.locationPoint ||
                          issue.territoryName ||
                          (hasCoords
                            ? `${issue.latitude?.toFixed(4)}, ${issue.longitude?.toFixed(4)}`
                            : 'No GPS coordinates')}
                      </p>
                      <button
                        type="button"
                        className="btn-text-sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedIssue(issue);
                        }}
                      >
                        Inspect &amp; Manage
                      </button>
                    </div>
                  );
                })}
              </div>
            </aside>
          </section>
        ) : (
          <ProblemHistoryView
            issues={filteredIssues}
            moderationMap={moderationMap}
            onSelectIssue={(issue) => setSelectedIssue(issue)}
          />
        )}
      </main>

      {selectedIssue && (
        <IssueDetailModal
          key={selectedIssue.issueId}
          issue={selectedIssue}
          statuses={statuses}
          departments={departments}
          currentDepartmentId={activeDepartmentId}
          initialModeration={moderationMap[selectedIssue.issueId]}
          onClose={() => setSelectedIssue(null)}
          onIssueUpdated={(updated, modStatus) => {
            setIssues((prev) => prev.map((it) => (it.issueId === updated.issueId ? updated : it)));
            setSelectedIssue(updated);
            if (modStatus) {
              setModerationMap((prev) => ({ ...prev, [updated.issueId]: modStatus }));
            }
          }}
          onIssueTransferred={(transferredId, targetDeptName) => {
            setSelectedIssue(null);
            setToastFeedback(
              `Report #${transferredId} transferred to ${targetDeptName}.`
            );
            void loadDashboardData(false);
          }}
        />
      )}

      {showProfileModal && (
        <DepartmentProfileModal
          profile={profile}
          department={activeDepartment}
          territories={territories}
          isAdmin={isAdmin}
          onChangePassword={!isAdmin ? () => void handleChangePassword() : undefined}
          onClose={() => setShowProfileModal(false)}
          onSaved={(updatedProfile, updatedDept) => {
            setProfile(updatedProfile);
            if (updatedDept) {
              setDepartments((prev) =>
                prev.map((d) => (d.departmentId === updatedDept.departmentId ? updatedDept : d))
              );
            }
            setToastFeedback('Department details updated.');
          }}
        />
      )}

      {showPasswordChangeNotice && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dept-password-notice-title"
          onClick={() => setShowPasswordChangeNotice(false)}
        >
          <div className="modal-card modal-card-sm" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 id="dept-password-notice-title">Complete Password Change</h2>
            </div>
            <div className="modal-body">
              <p>
                Complete your password change on the CivicPulse page opened in your browser. Once
                updated, your existing sessions are signed out and you must sign in again with
                your new password.
              </p>
            </div>
            <div className="modal-footer-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowPasswordChangeNotice(false)}
              >
                Not Now
              </button>
              <button
                type="button"
                className="btn-primary-action"
                onClick={() => void logout()}
              >
                <LogOut size={15} aria-hidden="true" />
                <span>Sign In Again</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
