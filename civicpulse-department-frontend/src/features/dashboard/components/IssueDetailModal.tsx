import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  FileCheck2,
  History,
  ImagePlus,
  MapPin,
  MessageSquare,
  Send,
  ThumbsUp,
  User as UserIcon,
  X,
  XCircle,
} from 'lucide-react';
import { departmentApi } from '../departmentApi';
import {
  WORKFLOW_STAGES,
  mapBackendStatusToStage,
  resolveBackendStatusForStage,
  type WorkflowStageKey,
} from '../statusWorkflow';
import type {
  AssignmentResponse,
  CommentResponse,
  DepartmentResponse,
  ImageResponse,
  IssueResponse,
  ModerationResponse,
  ModerationStatus,
  ResolutionResponse,
  StatusResponse,
} from '../types';
import { formatDateTime } from '../utils';
import { IssueMapView } from './IssueMapView';

interface IssueDetailModalProps {
  issue: IssueResponse;
  statuses: StatusResponse[];
  departments: DepartmentResponse[];
  currentDepartmentId: number | null;
  initialModeration?: ModerationStatus;
  onClose: () => void;
  onIssueUpdated: (updated: IssueResponse, moderationStatus?: ModerationStatus) => void;
  onIssueTransferred: (issueId: number, targetDepartmentName: string) => void;
}

export const IssueDetailModal: React.FC<IssueDetailModalProps> = ({
  issue,
  statuses,
  departments,
  currentDepartmentId,
  initialModeration,
  onClose,
  onIssueUpdated,
  onIssueTransferred,
}) => {
  const [liveIssue, setLiveIssue] = useState<IssueResponse>(issue);
  const [images, setImages] = useState<ImageResponse[]>([]);
  const [comments, setComments] = useState<CommentResponse[]>([]);
  const [moderation, setModeration] = useState<ModerationResponse | null>(null);
  const [assignments, setAssignments] = useState<AssignmentResponse[]>([]);
  const [resolution, setResolution] = useState<ResolutionResponse | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(true);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  // Reject form state
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  // Done / Resolution form state
  const [showResolveBox, setShowResolveBox] = useState(false);
  const [resolutionNote, setResolutionNote] = useState('');
  const [selectedResolutionFiles, setSelectedResolutionFiles] = useState<
    Array<{ file: File; previewUrl: string }>
  >([]);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const previewUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    const urls = previewUrlsRef.current;
    return () => {
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  // Transfer form state
  const [transferDeptId, setTransferDeptId] = useState<string>('');
  const [transferNote, setTransferNote] = useState('');

  // Comment input
  const [commentText, setCommentText] = useState('');

  const currentStage = mapBackendStatusToStage(liveIssue.statusName);
  const currentModStatus: ModerationStatus =
    moderation?.textModerationStatus || initialModeration || 'PENDING';

  const transferableDepartments = useMemo(
    () => departments.filter((d) => d.departmentId !== liveIssue.departmentId),
    [departments, liveIssue.departmentId]
  );

  const loadDetails = useCallback(async () => {
    const [freshIssueRes, imgRes, commentRes, modRes, assignRes, resRes] =
      await Promise.allSettled([
        departmentApi.getIssueById(issue.issueId),
        departmentApi.getIssueImages(issue.issueId),
        departmentApi.getIssueComments(issue.issueId),
        departmentApi.getModeration(issue.issueId),
        departmentApi.getAssignments(issue.issueId),
        departmentApi.getResolution(issue.issueId),
      ]);

    if (freshIssueRes.status === 'fulfilled') setLiveIssue(freshIssueRes.value);
    if (imgRes.status === 'fulfilled') setImages(imgRes.value);
    if (commentRes.status === 'fulfilled') setComments(commentRes.value);
    if (modRes.status === 'fulfilled') setModeration(modRes.value);
    if (assignRes.status === 'fulfilled') setAssignments(assignRes.value);
    if (resRes.status === 'fulfilled') setResolution(resRes.value);

    setLoadingDetails(false);
  }, [issue.issueId]);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      departmentApi.getIssueById(issue.issueId),
      departmentApi.getIssueImages(issue.issueId),
      departmentApi.getIssueComments(issue.issueId),
      departmentApi.getModeration(issue.issueId),
      departmentApi.getAssignments(issue.issueId),
      departmentApi.getResolution(issue.issueId),
    ]).then(([freshIssueRes, imgRes, commentRes, modRes, assignRes, resRes]) => {
      if (!active) return;
      if (freshIssueRes.status === 'fulfilled') setLiveIssue(freshIssueRes.value);
      if (imgRes.status === 'fulfilled') setImages(imgRes.value);
      if (commentRes.status === 'fulfilled') setComments(commentRes.value);
      if (modRes.status === 'fulfilled') setModeration(modRes.value);
      if (assignRes.status === 'fulfilled') setAssignments(assignRes.value);
      if (resRes.status === 'fulfilled') setResolution(resRes.value);
      setLoadingDetails(false);
    });
    return () => {
      active = false;
    };
  }, [issue.issueId]);

  const handleStageSelect = async (stageKey: WorkflowStageKey) => {
    setActionError('');
    setActionSuccess('');

    if (stageKey === 'DONE' && !resolution) {
      setShowResolveBox(true);
      return;
    }

    const matchedStatus = resolveBackendStatusForStage(stageKey, statuses);
    if (matchedStatus) {
      try {
        setBusyAction(`status-${stageKey}`);
        const updated = await departmentApi.updateIssue(liveIssue.issueId, {
          statusId: matchedStatus.statusId,
        });
        setLiveIssue(updated);
        onIssueUpdated(updated, currentModStatus);
        setActionSuccess(`Status updated to "${stageKey}" (${matchedStatus.statusName}).`);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Failed to update problem status');
      } finally {
        setBusyAction(null);
      }
      return;
    }

    if (stageKey === 'IDENTIFYING' && (liveIssue.departmentId || currentDepartmentId)) {
      try {
        setBusyAction(`status-${stageKey}`);
        const targetDept = liveIssue.departmentId || currentDepartmentId;
        if (targetDept) {
          await departmentApi.createAssignment(liveIssue.issueId, targetDept);
        }
        const refreshed = await departmentApi.getIssueById(liveIssue.issueId);
        setLiveIssue(refreshed);
        onIssueUpdated(refreshed, currentModStatus);
        await loadDetails();
        setActionSuccess('Problem assigned to department for investigation.');
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Failed to move to Identifying stage');
      } finally {
        setBusyAction(null);
      }
      return;
    }

    setActionError(
      `No matching "${stageKey}" status exists in the backend issue_statuses table yet. Use the backend status selector below or ask an Admin to add it.`
    );
  };

  const handleDirectBackendStatusChange = async (statusId: number) => {
    try {
      setActionError('');
      setActionSuccess('');
      setBusyAction('direct-status');
      const updated = await departmentApi.updateIssue(liveIssue.issueId, { statusId });
      setLiveIssue(updated);
      onIssueUpdated(updated, currentModStatus);
      setActionSuccess(`Backend status updated to ${updated.statusName}.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update status');
    } finally {
      setBusyAction(null);
    }
  };

  const MAX_RESOLUTION_IMAGES = 5;
  const MAX_RESOLUTION_IMAGE_BYTES = 5 * 1024 * 1024;
  const ALLOWED_RESOLUTION_MIME = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
  ]);

  const handleResolutionFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []);
    e.target.value = '';
    if (fileList.length === 0) return;

    setActionError('');
    const nextFiles = [...selectedResolutionFiles];

    for (const file of fileList) {
      if (nextFiles.length >= MAX_RESOLUTION_IMAGES) {
        setActionError(`Maximum ${MAX_RESOLUTION_IMAGES} completion images are allowed.`);
        break;
      }
      const lowerName = file.name.toLowerCase();
      const hasAllowedExt =
        lowerName.endsWith('.jpg') ||
        lowerName.endsWith('.jpeg') ||
        lowerName.endsWith('.png') ||
        lowerName.endsWith('.webp');
      if (!ALLOWED_RESOLUTION_MIME.has(file.type.toLowerCase()) && !hasAllowedExt) {
        setActionError(
          `Unsupported file "${file.name}". Only JPG, JPEG, PNG, and WebP images are allowed.`
        );
        continue;
      }
      if (file.size > MAX_RESOLUTION_IMAGE_BYTES) {
        setActionError(`"${file.name}" exceeds the 5 MB per-image size limit.`);
        continue;
      }
      const previewUrl = URL.createObjectURL(file);
      previewUrlsRef.current.push(previewUrl);
      nextFiles.push({ file, previewUrl });
    }

    setSelectedResolutionFiles(nextFiles);
  };

  const handleRemoveResolutionFile = (index: number) => {
    setSelectedResolutionFiles((prev) => {
      const removed = prev[index];
      if (removed) {
        URL.revokeObjectURL(removed.previewUrl);
      }
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleSubmitResolution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolutionNote.trim()) {
      setActionError('Please enter a resolution description before marking as Done.');
      return;
    }

    try {
      setActionError('');
      setActionSuccess('');
      setBusyAction('resolve');
      setUploadProgress(selectedResolutionFiles.length > 0 ? 0 : null);

      const created = await departmentApi.createResolutionWithImages(
        liveIssue.issueId,
        resolutionNote.trim(),
        selectedResolutionFiles.map((item) => item.file),
        (percent) => setUploadProgress(percent)
      );

      for (const item of selectedResolutionFiles) {
        URL.revokeObjectURL(item.previewUrl);
      }
      setSelectedResolutionFiles([]);
      setUploadProgress(null);
      setResolution(created);
      setShowResolveBox(false);
      const refreshed = await departmentApi.getIssueById(liveIssue.issueId);
      setLiveIssue(refreshed);
      onIssueUpdated(refreshed, currentModStatus);
      setActionSuccess('Problem marked as Done and completion evidence uploaded.');
    } catch (err) {
      setUploadProgress(null);
      setActionError(err instanceof Error ? err.message : 'Failed to record resolution');
    } finally {
      setBusyAction(null);
    }
  };

  const handleAcceptReport = async () => {
    try {
      setActionError('');
      setActionSuccess('');
      setBusyAction('accept');
      const updatedMod = await departmentApi.setModerationStatus(liveIssue.issueId, 'APPROVED');
      setModeration(updatedMod);

      // If still in Pending, automatically move to Identifying if a status exists
      let updatedIssue = liveIssue;
      if (currentStage === 'PENDING') {
        const identifyingStatus = resolveBackendStatusForStage('IDENTIFYING', statuses);
        if (identifyingStatus) {
          updatedIssue = await departmentApi.updateIssue(liveIssue.issueId, {
            statusId: identifyingStatus.statusId,
          });
        } else if (liveIssue.departmentId || currentDepartmentId) {
          const deptId = liveIssue.departmentId || (currentDepartmentId as number);
          await departmentApi.createAssignment(liveIssue.issueId, deptId);
          updatedIssue = await departmentApi.getIssueById(liveIssue.issueId);
        }
      }

      setLiveIssue(updatedIssue);
      onIssueUpdated(updatedIssue, 'APPROVED');
      setShowRejectBox(false);
      setActionSuccess('Report accepted by department.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to accept report');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRejectReport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setActionError('');
      setActionSuccess('');
      setBusyAction('reject');
      const updatedMod = await departmentApi.setModerationStatus(liveIssue.issueId, 'REJECTED');
      setModeration(updatedMod);

      if (rejectReason.trim()) {
        const newComment = await departmentApi.addIssueComment(
          liveIssue.issueId,
          `[Department Rejection Reason]: ${rejectReason.trim()}`
        );
        setComments((prev) => [...prev, newComment]);
        setRejectReason('');
      }

      setShowRejectBox(false);
      onIssueUpdated(liveIssue, 'REJECTED');
      setActionSuccess('Report rejected and citizen notified.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to reject report');
    } finally {
      setBusyAction(null);
    }
  };

  const handleTransferDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = Number(transferDeptId);
    if (!targetId) {
      setActionError('Select the target department to transfer this report.');
      return;
    }

    const targetDept = departments.find((d) => d.departmentId === targetId);
    const targetName = targetDept?.departmentName || `Department #${targetId}`;

    try {
      setActionError('');
      setActionSuccess('');
      setBusyAction('transfer');

      await departmentApi.createAssignment(liveIssue.issueId, targetId);
      await departmentApi.updateIssue(liveIssue.issueId, { departmentId: targetId });

      if (transferNote.trim()) {
        await departmentApi.addIssueComment(
          liveIssue.issueId,
          `[Transferred to ${targetName}]: ${transferNote.trim()}`
        );
      }

      onIssueTransferred(liveIssue.issueId, targetName);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to transfer report');
      setBusyAction(null);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    try {
      setActionError('');
      setBusyAction('comment');
      const added = await departmentApi.addIssueComment(liveIssue.issueId, commentText.trim());
      setComments((prev) => [...prev, added]);
      setCommentText('');
      onIssueUpdated(
        { ...liveIssue, commentCount: (liveIssue.commentCount || 0) + 1 },
        currentModStatus
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to post update comment');
    } finally {
      setBusyAction(null);
    }
  };

  const historyEvents = useMemo(() => {
    const events: { id: string; timestamp: string; title: string; detail: string; tone: string }[] =
      [];

    events.push({
      id: 'created',
      timestamp: liveIssue.createdAt,
      title: 'Problem Reported',
      detail: `Submitted by ${liveIssue.userFullName || 'Citizen'} (${liveIssue.userEmail || 'N/A'})`,
      tone: 'amber',
    });

    if (moderation?.reviewedAt) {
      events.push({
        id: 'moderation',
        timestamp: moderation.reviewedAt,
        title: `Department Decision: ${moderation.textModerationStatus}`,
        detail: `Reviewed by official #${moderation.reviewedBy ?? 'Staff'}`,
        tone: moderation.textModerationStatus === 'REJECTED' ? 'red' : 'teal',
      });
    }

    assignments.forEach((a) => {
      events.push({
        id: `assign-${a.assignmentId}`,
        timestamp: a.assignedAt,
        title: `Assigned / Transferred to ${a.departmentName}`,
        detail: a.assignedUserFullName
          ? `Assigned official: ${a.assignedUserFullName}`
          : 'Department queue assignment',
        tone: 'blue',
      });
      if (a.completedAt) {
        events.push({
          id: `assign-done-${a.assignmentId}`,
          timestamp: a.completedAt,
          title: `Assignment Completed (${a.departmentName})`,
          detail: 'Marked completed',
          tone: 'green',
        });
      }
    });

    if (resolution) {
      events.push({
        id: 'resolution',
        timestamp: resolution.resolvedAt,
        title: 'Problem Resolved (Done)',
        detail: `${resolution.resolutionDescription} — by ${resolution.resolvedByUserName || 'Official'}`,
        tone: 'green',
      });
    }

    return events.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }, [liveIssue, moderation, assignments, resolution]);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Problem Details">
      <div className="modal-panel modal-panel-lg">
        <div className="modal-header">
          <div>
            <div className="modal-badges">
              <span className="id-chip">#{liveIssue.issueId}</span>
              <span className={`sev-pill sev-${liveIssue.severity.toLowerCase()}`}>
                {liveIssue.severity}
              </span>
              <span className={`mod-pill mod-${currentModStatus.toLowerCase()}`}>
                {currentModStatus === 'APPROVED'
                  ? 'Accepted'
                  : currentModStatus === 'REJECTED'
                    ? 'Rejected'
                    : currentModStatus === 'FLAGGED'
                      ? 'Flagged'
                      : 'Pending Review'}
              </span>
              {liveIssue.categoryName && (
                <span className="meta-chip">{liveIssue.categoryName}</span>
              )}
            </div>
            <h2 className="modal-title">{liveIssue.title}</h2>
          </div>

          <button type="button" className="btn-modal-close" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          {actionError && (
            <div className="alert-banner alert-error" role="alert">
              {actionError}
            </div>
          )}
          {actionSuccess && (
            <div className="alert-banner alert-success" role="status">
              {actionSuccess}
            </div>
          )}

          {/* 4-Stage Status Pipeline */}
          <section className="detail-section">
            <div className="section-head">
              <h3>Problem Workflow Status</h3>
              <span className="backend-status-tag">
                DB Status: <strong>{liveIssue.statusName || 'UNKNOWN'}</strong>
              </span>
            </div>

            <div className="stage-stepper">
              {WORKFLOW_STAGES.map((stage) => {
                const isActive = currentStage === stage.key;
                const currentIdx = WORKFLOW_STAGES.findIndex((s) => s.key === currentStage);
                const stageIdx = WORKFLOW_STAGES.findIndex((s) => s.key === stage.key);
                const isCompleted = stageIdx < currentIdx;

                return (
                  <button
                    key={stage.key}
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleStageSelect(stage.key)}
                    className={`stage-step ${isActive ? 'active' : ''} ${
                      isCompleted ? 'completed' : ''
                    }`}
                  >
                    <span className="stage-step-num">{stage.stepNumber}</span>
                    <span className="stage-step-text">
                      <strong>{stage.label}</strong>
                      <small>{stage.description}</small>
                    </span>
                  </button>
                );
              })}
            </div>

            {statuses.length > 0 && (
              <div className="direct-status-row">
                <label htmlFor="direct-status-select">Direct DB Status:</label>
                <select
                  id="direct-status-select"
                  value={liveIssue.statusId ?? ''}
                  disabled={busyAction !== null}
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    if (id) void handleDirectBackendStatusChange(id);
                  }}
                >
                  {statuses.map((st) => (
                    <option key={st.statusId} value={st.statusId}>
                      {st.statusName}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {showResolveBox && !resolution && (
              <form className="inline-action-card" onSubmit={(e) => void handleSubmitResolution(e)}>
                <h4>Mark Problem as Done &amp; Record Resolution</h4>
                <textarea
                  rows={3}
                  placeholder="Describe what actions were taken to resolve this problem..."
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  required
                />
                <div style={{ marginTop: 8, marginBottom: 8 }}>
                  <label
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: '1px dashed #94a3b8',
                      cursor: busyAction === 'resolve' ? 'not-allowed' : 'pointer',
                      fontSize: 13,
                      fontWeight: 600,
                      background: '#f8fafc',
                    }}
                  >
                    <ImagePlus size={15} />
                    <span>
                      Upload Completion Photos ({selectedResolutionFiles.length}/
                      {MAX_RESOLUTION_IMAGES})
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/jpg,image/png,image/webp"
                      multiple
                      disabled={
                        busyAction === 'resolve' ||
                        selectedResolutionFiles.length >= MAX_RESOLUTION_IMAGES
                      }
                      onChange={handleResolutionFileSelect}
                      style={{ display: 'none' }}
                    />
                  </label>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                    JPG, JPEG, PNG, or WebP &middot; max 5 MB each &middot; up to 5 photos
                  </div>
                </div>

                {selectedResolutionFiles.length > 0 && (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))',
                      gap: 8,
                      marginBottom: 10,
                    }}
                  >
                    {selectedResolutionFiles.map((item, idx) => (
                      <div
                        key={item.previewUrl}
                        style={{
                          position: 'relative',
                          border: '1px solid #cbd5e1',
                          borderRadius: 8,
                          overflow: 'hidden',
                          background: '#fff',
                        }}
                      >
                        <img
                          src={item.previewUrl}
                          alt={item.file.name}
                          style={{ width: '100%', height: 76, objectFit: 'cover', display: 'block' }}
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveResolutionFile(idx)}
                          disabled={busyAction === 'resolve'}
                          aria-label={`Remove ${item.file.name}`}
                          style={{
                            position: 'absolute',
                            top: 4,
                            right: 4,
                            width: 22,
                            height: 22,
                            borderRadius: '50%',
                            border: 'none',
                            background: 'rgba(15, 23, 42, 0.75)',
                            color: '#fff',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {uploadProgress !== null && (
                  <div style={{ marginBottom: 10 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                      Uploading completion photos... {uploadProgress}%
                    </div>
                    <div
                      style={{
                        height: 6,
                        borderRadius: 999,
                        background: '#e2e8f0',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: `${uploadProgress}%`,
                          height: '100%',
                          background: '#0f766e',
                          transition: 'width 150ms ease',
                        }}
                      />
                    </div>
                  </div>
                )}
                <div className="inline-action-btns">
                  <button
                    type="submit"
                    className="btn-primary-sm"
                    disabled={busyAction === 'resolve'}
                  >
                    <FileCheck2 size={15} />
                    <span>{busyAction === 'resolve' ? 'Saving...' : 'Confirm Done'}</span>
                  </button>
                  <button
                    type="button"
                    className="btn-secondary-sm"
                    onClick={() => setShowResolveBox(false)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Accept / Reject & Transfer Grid */}
          <div className="detail-two-col">
            <section className="detail-section">
              <h3>Accept or Reject Report</h3>
              <p className="section-hint">
                Verify whether this citizen report is valid and actionable for your department.
              </p>
              <div className="decision-btns">
                <button
                  type="button"
                  disabled={busyAction !== null || currentModStatus === 'APPROVED'}
                  onClick={() => void handleAcceptReport()}
                  className="btn-accept"
                >
                  <CheckCircle2 size={16} />
                  <span>
                    {currentModStatus === 'APPROVED'
                      ? 'Accepted'
                      : busyAction === 'accept'
                        ? 'Accepting...'
                        : 'Accept Report'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => setShowRejectBox((prev) => !prev)}
                  className="btn-reject"
                >
                  <XCircle size={16} />
                  <span>{currentModStatus === 'REJECTED' ? 'Rejected' : 'Reject Report'}</span>
                </button>
              </div>

              {showRejectBox && (
                <form className="inline-action-card" onSubmit={(e) => void handleRejectReport(e)}>
                  <textarea
                    rows={2}
                    placeholder="Reason for rejecting this report (sent as comment to citizen)..."
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                  />
                  <div className="inline-action-btns">
                    <button
                      type="submit"
                      className="btn-danger-sm"
                      disabled={busyAction === 'reject'}
                    >
                      {busyAction === 'reject' ? 'Rejecting...' : 'Confirm Reject'}
                    </button>
                    <button
                      type="button"
                      className="btn-secondary-sm"
                      onClick={() => setShowRejectBox(false)}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </section>

            <section className="detail-section">
              <h3>Transfer to Correct Department</h3>
              <p className="section-hint">
                If a user tagged the wrong department, route this report to the responsible
                department.
              </p>
              <form className="transfer-form" onSubmit={(e) => void handleTransferDepartment(e)}>
                <select
                  value={transferDeptId}
                  onChange={(e) => setTransferDeptId(e.target.value)}
                  disabled={busyAction !== null}
                >
                  <option value="">Select correct department...</option>
                  {transferableDepartments.map((dept) => (
                    <option key={dept.departmentId} value={dept.departmentId}>
                      {dept.departmentName}
                      {dept.territoryName ? ` (${dept.territoryName})` : ''}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Optional transfer note (e.g. Water supply issue)"
                  value={transferNote}
                  onChange={(e) => setTransferNote(e.target.value)}
                  disabled={busyAction !== null}
                />
                <button
                  type="submit"
                  className="btn-transfer"
                  disabled={busyAction !== null || !transferDeptId}
                >
                  <ArrowRightLeft size={15} />
                  <span>
                    {busyAction === 'transfer' ? 'Transferring...' : 'Transfer Department'}
                  </span>
                </button>
              </form>
            </section>
          </div>

          {/* Description, Reporter Metadata & Map */}
          <div className="detail-two-col">
            <section className="detail-section">
              <h3>Report Details</h3>
              <p className="issue-full-desc">{liveIssue.description}</p>

              <dl className="meta-dl">
                <div>
                  <dt>
                    <UserIcon size={13} /> Reporter
                  </dt>
                  <dd>{liveIssue.userFullName || 'Unknown Citizen'}</dd>
                </div>
                <div>
                  <dt>
                    <Clock size={13} /> Reported On
                  </dt>
                  <dd>{formatDateTime(liveIssue.createdAt)}</dd>
                </div>
                <div>
                  <dt>
                    <MapPin size={13} /> Location
                  </dt>
                  <dd>
                    {liveIssue.locationPoint || liveIssue.territoryName || 'No address label'}
                    {liveIssue.latitude !== null && liveIssue.longitude !== null && (
                      <span className="coords-sub">
                        ({liveIssue.latitude.toFixed(5)}, {liveIssue.longitude.toFixed(5)})
                      </span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>
                    <ThumbsUp size={13} /> Community Engagement
                  </dt>
                  <dd>
                    {liveIssue.upvoteCount} upvotes &middot; {liveIssue.commentCount} comments
                  </dd>
                </div>
              </dl>

              {images.length > 0 && (
                <div className="issue-images-grid">
                  {images.map((img) => (
                    <a
                      key={img.imageId}
                      href={img.imageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="issue-img-thumb"
                    >
                      <img src={img.imageUrl} alt={img.originalFilename || 'Issue photo'} />
                    </a>
                  ))}
                </div>
              )}

              {resolution &&
                ((resolution.resolutionImages && resolution.resolutionImages.length > 0) ||
                  resolution.resolutionImage) && (
                  <div style={{ marginTop: 14 }}>
                    <h4 style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>
                      Department Completion Photos
                    </h4>
                    <div className="issue-images-grid">
                      {resolution.resolutionImages && resolution.resolutionImages.length > 0 ? (
                        resolution.resolutionImages.map((img) => (
                          <a
                            key={img.imageId}
                            href={img.imageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="issue-img-thumb"
                          >
                            <img
                              src={img.imageUrl}
                              alt={img.originalFilename || 'Department completion photo'}
                            />
                          </a>
                        ))
                      ) : resolution.resolutionImage ? (
                        <a
                          href={resolution.resolutionImage}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="issue-img-thumb"
                        >
                          <img
                            src={resolution.resolutionImage}
                            alt="Department completion photo"
                          />
                        </a>
                      ) : null}
                    </div>
                  </div>
                )}
            </section>

            <section className="detail-section">
              <h3>Report Location Map</h3>
              <IssueMapView
                issues={[liveIssue]}
                moderationMap={{ [liveIssue.issueId]: currentModStatus }}
                selectedIssueId={liveIssue.issueId}
                height="270px"
                emptyMessage="This report does not have GPS coordinates."
              />
            </section>
          </div>

          {/* Problem History & Comments */}
          <div className="detail-two-col">
            <section className="detail-section">
              <h3>
                <History size={16} /> Problem History Timeline
              </h3>
              {loadingDetails ? (
                <p className="muted-text">Loading history...</p>
              ) : (
                <ul className="timeline-list">
                  {historyEvents.map((ev) => (
                    <li key={ev.id} className={`timeline-item tone-${ev.tone}`}>
                      <div className="timeline-dot" />
                      <div className="timeline-content">
                        <div className="timeline-head">
                          <strong>{ev.title}</strong>
                          <span>{formatDateTime(ev.timestamp)}</span>
                        </div>
                        <p>{ev.detail}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="detail-section">
              <h3>
                <MessageSquare size={16} /> Official Updates &amp; Comments ({comments.length})
              </h3>
              <div className="comments-list">
                {comments.length === 0 ? (
                  <p className="muted-text">No comments yet.</p>
                ) : (
                  comments.map((c) => (
                    <div key={c.commentId} className="comment-card">
                      <div className="comment-head">
                        <strong>{c.userFullName || 'User'}</strong>
                        <span>{formatDateTime(c.createdAt)}</span>
                      </div>
                      <p>{c.commentText}</p>
                    </div>
                  ))
                )}
              </div>

              <form className="comment-form" onSubmit={(e) => void handleAddComment(e)}>
                <input
                  type="text"
                  placeholder="Write an official update or reply to the citizen..."
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  disabled={busyAction !== null}
                />
                <button
                  type="submit"
                  className="btn-primary-sm"
                  disabled={busyAction !== null || !commentText.trim()}
                >
                  <Send size={14} />
                  <span>Send</span>
                </button>
              </form>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
