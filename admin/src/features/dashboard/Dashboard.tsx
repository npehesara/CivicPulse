import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, ClipboardList, Clock, MapPin, RotateCcw } from 'lucide-react';
import { fetchDashboardData, type DashboardData, type StatusBucket } from './dashboardService';
import type { RecentActivityItem } from './dashboardMockData';

const getMockStatusBadgeClass = (status: RecentActivityItem['status']) => {
  if (status === 'Pending') return 'badge badge-pending';
  if (status === 'In Progress') return 'badge badge-info';
  return 'badge badge-success';
};

const getIssueStatusBadgeClass = (statusName: string | null) => {
  const normalized = (statusName || '').toUpperCase();
  if (normalized === 'RESOLVED' || normalized === 'CLOSED') return 'badge badge-success';
  if (normalized === 'IN_PROGRESS' || normalized === 'ASSIGNED') return 'badge badge-info';
  return 'badge badge-pending';
};

const getBucketBadgeClass = (bucket: StatusBucket) => {
  if (bucket === 'resolved') return 'badge badge-success';
  if (bucket === 'active') return 'badge badge-info';
  if (bucket === 'pending') return 'badge badge-pending';
  return 'badge badge-neutral';
};

const formatDateTime = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const Dashboard: React.FC = () => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loadedKey, setLoadedKey] = useState(-1);
  const [error, setError] = useState('');
  const [reloadCount, setReloadCount] = useState(0);

  const loading = loadedKey !== reloadCount;

  useEffect(() => {
    let active = true;

    fetchDashboardData()
      .then((result) => {
        if (!active) return;
        setData(result);
        setError('');
        setLoadedKey(reloadCount);
      })
      .catch((err: unknown) => {
        if (!active) return;
        const message =
          err instanceof Error ? err.message : 'Unable to load dashboard metrics.';
        setError(message);
        setLoadedKey(reloadCount);
      });

    return () => {
      active = false;
    };
  }, [reloadCount]);

  const summary = data?.summary;

  const totalHint = summary
    ? [
        `${summary.inProgressComplaints} active`,
        `${summary.resolvedComplaints} resolved`,
        ...(summary.customStatusComplaints > 0
          ? [`${summary.customStatusComplaints} other`]
          : []),
      ].join(' • ')
    : 'All submitted civic issues';

  const summaryCards = [
    {
      label: 'Total Complaints',
      value: summary ? summary.totalComplaints : '—',
      hint: totalHint,
      icon: ClipboardList,
      isWarning: false,
      to: '/complaints',
    },
    {
      label: 'Pending Complaints',
      value: summary ? summary.pendingComplaints : '—',
      hint: 'Reported & awaiting review/action',
      icon: Clock,
      isWarning: true,
      to: '/complaints',
    },
    {
      label: 'Registered Departments',
      value: summary ? summary.registeredDepartments : '—',
      hint: 'Active institutional profiles',
      icon: Building2,
      isWarning: false,
      to: '/departments',
    },
    {
      label: 'Registered Territories',
      value: summary ? summary.registeredTerritories : '—',
      hint: summary
        ? `${summary.provinceCount} provinces • ${summary.districtCount} districts`
        : 'Provinces and districts',
      icon: MapPin,
      isWarning: false,
      to: '/territories',
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-heading">Admin Overview</h1>
          <p className="page-subheading">
            Monitor complaints, institutional departments, and territories across CivicPulse.
          </p>
        </div>
        {data?.isPreview ? (
          <span className="demo-pill">Sample Preview Data</span>
        ) : (
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setReloadCount((c) => c + 1)}
            disabled={loading}
          >
            <RotateCcw size={14} aria-hidden="true" />
            <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        )}
      </div>

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setReloadCount((c) => c + 1)}
          >
            Retry
          </button>
        </div>
      )}

      <section className="stats-grid" aria-label="Platform Summary">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.label} to={card.to} className="stat-card stat-card-link">
              <div>
                <div className="stat-label">{card.label}</div>
                <div className="stat-value">{loading && !data ? '…' : card.value}</div>
                <div className="stat-hint">{card.hint}</div>
              </div>
              <div
                className={`stat-icon ${card.isWarning ? 'warning' : ''}`}
                aria-hidden="true"
              >
                <Icon size={20} />
              </div>
            </Link>
          );
        })}
      </section>

      {summary && summary.statusBreakdown.length > 0 && (
        <section
          className="card"
          style={{ marginBottom: 20 }}
          aria-label="Complaints by Status"
        >
          <div className="card-header">
            <div>
              <h2 className="card-title">Complaints by Status</h2>
              <p className="card-subtitle">
                Live breakdown across all configured workflow statuses
              </p>
            </div>
          </div>
          <div className="status-breakdown-grid">
            {summary.statusBreakdown.map((status) => (
              <Link
                key={status.statusId}
                to={`/complaints?statusId=${status.statusId}`}
                className="status-breakdown-item"
              >
                <span className={getBucketBadgeClass(status.bucket)}>
                  {status.statusName}
                </span>
                <span className="status-breakdown-count">{status.count}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="card" aria-label="Recent Activity">
        <div className="card-header">
          <div>
            <h2 className="card-title">Recent Complaints</h2>
            <p className="card-subtitle">Latest complaint submissions across territories</p>
          </div>
          <Link to="/complaints" className="btn-secondary">
            View All Complaints
          </Link>
        </div>

        <div className="activity-list">
          {loading && !data ? (
            <div className="table-empty">Loading recent complaints...</div>
          ) : data?.isPreview ? (
            data.mockActivities.map((item) => (
              <div key={item.id} className="activity-item">
                <div className="activity-main">
                  <div className="activity-title">{item.title}</div>
                  <div className="activity-meta">Territory: {item.territory}</div>
                </div>
                <div className="activity-right">
                  <span className={getMockStatusBadgeClass(item.status)}>{item.status}</span>
                  <span className="activity-time">{item.timeAgo}</span>
                </div>
              </div>
            ))
          ) : !data || data.recentIssues.length === 0 ? (
            <div className="table-empty">No complaints have been submitted yet.</div>
          ) : (
            data.recentIssues.map((issue) => (
              <Link
                key={issue.issueId}
                to={`/complaints?issueId=${issue.issueId}`}
                className="activity-item activity-item-link"
              >
                <div className="activity-main">
                  <div className="activity-title">{issue.title}</div>
                  <div className="activity-meta">
                    Territory: {issue.territoryName || 'Unassigned'} • Category:{' '}
                    {issue.categoryName || 'Uncategorized'}
                    {issue.departmentName ? ` • Dept: ${issue.departmentName}` : ''}
                  </div>
                </div>
                <div className="activity-right">
                  <span className={getIssueStatusBadgeClass(issue.statusName)}>
                    {issue.statusName || 'UNKNOWN'}
                  </span>
                  <span className="activity-time">{formatDateTime(issue.createdAt)}</span>
                </div>
              </Link>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
