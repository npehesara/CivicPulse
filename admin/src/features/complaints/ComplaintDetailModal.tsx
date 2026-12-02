import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  MapPin,
  MessageSquare,
  Pencil,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  createComplaintAssignment,
  createComplaintResolution,
  deleteComplaint,
  deleteComplaintComment,
  fetchComplaintAssignments,
  fetchComplaintComments,
  fetchComplaintImages,
  fetchComplaintModeration,
  fetchComplaintResolution,
  searchOfficialUsers,
  updateComplaint,
  updateComplaintModeration,
  updateComplaintResolution,
} from './complaintsService';
import type {
  AssignmentInfo,
  CommentInfo,
  ComplaintSeverity,
  IssueImageInfo,
  IssueItem,
  ModerationInfo,
  ModerationStatus,
  OfficialUserOption,
  ResolutionInfo,
  StatusOption,
} from '../../types/complaints';
import type { DepartmentItem } from '../../types/departments';

interface ComplaintDetailModalProps {
  issue: IssueItem;
  statuses: StatusOption[];
  departments: DepartmentItem[];
  onRefreshStatuses: () => Promise<StatusOption[]>;
  onIssueUpdated: (updated: IssueItem) => void;
  onIssueDeleted: (deletedId: number) => void;
  onClose: () => void;
}

const formatDateTime = (value: string | null) => {
  if (!value) return 'Not available';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
};

const formatScore = (score: number | null) => {
  if (score === null || score === undefined) return 'Not scored';
  return `${Math.round(score * 100)}% (${score.toFixed(2)})`;
};

const getModerationBadgeClass = (status: ModerationStatus) => {
  if (status === 'APPROVED') return 'badge badge-success';
  if (status === 'FLAGGED' || status === 'REJECTED') return 'badge badge-danger';
  return 'badge badge-pending';
};

const isSafeHttpUrl = (value: string | null | undefined): value is string => {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

export const ComplaintDetailModal: React.FC<ComplaintDetailModalProps> = ({
  issue,
  statuses,
  departments,
  onRefreshStatuses,
  onIssueUpdated,
  onIssueDeleted,
  onClose,
}) => {
  const [moderation, setModeration] = useState<ModerationInfo | null>(null);
  const [images, setImages] = useState<IssueImageInfo[]>([]);
  const [assignments, setAssignments] = useState<AssignmentInfo[]>([]);
  const [resolution, setResolution] = useState<ResolutionInfo | null>(null);
  const [comments, setComments] = useState<CommentInfo[]>([]);
  const [detailsLoading, setDetailsLoading] = useState(true);
  const [detailsError, setDetailsError] = useState('');

  // Status & severity update state
  const [nextStatusId, setNextStatusId] = useState(
    issue.statusId ? String(issue.statusId) : ''
  );
  const [nextSeverity, setNextSeverity] = useState<ComplaintSeverity>(issue.severity);
  const [savingIssue, setSavingIssue] = useState(false);

  // Assignment state
  const [assignDepartmentId, setAssignDepartmentId] = useState(
    issue.departmentId ? String(issue.departmentId) : ''
  );
  const [officialQuery, setOfficialQuery] = useState('');
  const [officialResults, setOfficialResults] = useState<OfficialUserOption[]>([]);
  const [officialSearchLoading, setOfficialSearchLoading] = useState(false);
  const [officialSearchedQuery, setOfficialSearchedQuery] = useState('');
  const [selectedOfficialId, setSelectedOfficialId] = useState('');
  const [assigning, setAssigning] = useState(false);

  // Moderation state
  const [moderationStatus, setModerationStatus] = useState<ModerationStatus>('PENDING');
  const [privacyDetected, setPrivacyDetected] = useState(false);
  const [savingModeration, setSavingModeration] = useState(false);

  // Resolution state
  const [resolutionText, setResolutionText] = useState('');
  const [resolutionImageUrl, setResolutionImageUrl] = useState('');
  const [editingResolution, setEditingResolution] = useState(false);
  const [resolving, setResolving] = useState(false);

  // Delete state
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletingIssue, setDeletingIssue] = useState(false);
  const [deletingCommentId, setDeletingCommentId] = useState<number | null>(null);

  // Action feedback
  const [actionSuccess, setActionSuccess] = useState('');
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      fetchComplaintModeration(issue.issueId),
      fetchComplaintImages(issue.issueId),
      fetchComplaintAssignments(issue.issueId),
      fetchComplaintResolution(issue.issueId),
      fetchComplaintComments(issue.issueId),
    ])
      .then(([modResult, imgResult, assignResult, resResult, commentResult]) => {
        if (cancelled) return;
        setModeration(modResult);
        if (modResult) {
          setModerationStatus(modResult.textModerationStatus);
          setPrivacyDetected(Boolean(modResult.privacyDetected));
        }
        setImages(imgResult);
        setAssignments(assignResult);
        setResolution(resResult);
        setComments(commentResult);
        setDetailsLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : 'Unable to load full complaint details.';
        setDetailsError(message);
        setDetailsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [issue.issueId]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    const trimmed = officialQuery.trim();
    if (!trimmed) {
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      searchOfficialUsers(trimmed)
        .then((results) => {
          if (cancelled) return;
          setOfficialResults(results);
          setOfficialSearchedQuery(trimmed);
          setOfficialSearchLoading(false);
        })
        .catch(() => {
          if (cancelled) return;
          setOfficialResults([]);
          setOfficialSearchedQuery(trimmed);
          setOfficialSearchLoading(false);
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [officialQuery]);

  const clearFeedback = () => {
    setActionSuccess('');
    setActionError('');
  };

  const hasSelectedValidStatus =
    Boolean(nextStatusId) &&
    statuses.some((s) => String(s.statusId) === nextStatusId);

  const handleSaveStatusAndSeverity = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setSavingIssue(true);
    try {
      const updated = await updateComplaint(issue.issueId, {
        statusId: nextStatusId ? Number(nextStatusId) : undefined,
        severity: nextSeverity,
      });
      onIssueUpdated(updated);
      setActionSuccess('Complaint status and severity updated.');
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to update complaint.');
    } finally {
      setSavingIssue(false);
    }
  };

  const handleAssignDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignDepartmentId) {
      setActionError('Please select a department to assign.');
      return;
    }
    clearFeedback();
    setAssigning(true);
    try {
      const created = await createComplaintAssignment(issue.issueId, {
        departmentId: Number(assignDepartmentId),
        assignedUserId: selectedOfficialId ? Number(selectedOfficialId) : null,
      });
      setAssignments((prev) => [created, ...prev]);

      // Backend lazily creates ASSIGNED on first assignment; refresh statuses list
      const latestStatuses = await onRefreshStatuses();
      const assignedStatus = latestStatuses.find(
        (s) => s.statusName.toUpperCase() === 'ASSIGNED'
      );
      const dept = departments.find(
        (d) => d.departmentId === Number(assignDepartmentId)
      );
      const shouldTransitionStatus =
        Boolean(assignedStatus) &&
        (!issue.statusName ||
          issue.statusName.toUpperCase() === 'REPORTED' ||
          issue.statusName.toUpperCase() === 'UNDER_REVIEW');

      if (shouldTransitionStatus && assignedStatus) {
        setNextStatusId(String(assignedStatus.statusId));
      }

      onIssueUpdated({
        ...issue,
        departmentId: Number(assignDepartmentId),
        departmentName:
          created.departmentName || dept?.departmentName || issue.departmentName,
        statusId:
          shouldTransitionStatus && assignedStatus
            ? assignedStatus.statusId
            : issue.statusId,
        statusName:
          shouldTransitionStatus && assignedStatus
            ? assignedStatus.statusName
            : issue.statusName,
      });
      setSelectedOfficialId('');
      setOfficialQuery('');
      setOfficialResults([]);
      setOfficialSearchedQuery('');
      setOfficialSearchLoading(false);
      setActionSuccess('Complaint assigned to department successfully.');
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to assign complaint.');
    } finally {
      setAssigning(false);
    }
  };

  const handleSaveModeration = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setSavingModeration(true);
    try {
      const updated = await updateComplaintModeration(issue.issueId, {
        textModerationStatus: moderationStatus,
        privacyDetected,
      });
      setModeration(updated);
      setActionSuccess(`Moderation updated to ${updated.textModerationStatus}.`);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to update moderation status.'
      );
    } finally {
      setSavingModeration(false);
    }
  };

  const handleSubmitResolution = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedDesc = resolutionText.trim();
    const trimmedImg = resolutionImageUrl.trim();
    if (!trimmedDesc) {
      setActionError('Resolution description is required.');
      return;
    }
    if (trimmedImg && !isSafeHttpUrl(trimmedImg)) {
      setActionError('Resolution image URL must start with http:// or https://.');
      return;
    }
    clearFeedback();
    setResolving(true);
    try {
      if (resolution && editingResolution) {
        const updated = await updateComplaintResolution(resolution.resolutionId, {
          resolutionDescription: trimmedDesc,
          resolutionImage: trimmedImg || '',
        });
        setResolution(updated);
        setEditingResolution(false);
        setActionSuccess('Resolution updated successfully.');
      } else {
        const created = await createComplaintResolution(issue.issueId, {
          resolutionDescription: trimmedDesc,
          resolutionImage: trimmedImg || null,
        });
        setResolution(created);
        setResolutionText('');
        setResolutionImageUrl('');

        // Backend lazily creates RESOLVED on first resolution; refresh statuses list
        const latestStatuses = await onRefreshStatuses();
        const resolvedStatus = latestStatuses.find(
          (s) => s.statusName.toUpperCase() === 'RESOLVED'
        );
        if (resolvedStatus) {
          setNextStatusId(String(resolvedStatus.statusId));
        }
        onIssueUpdated({
          ...issue,
          statusId: resolvedStatus ? resolvedStatus.statusId : issue.statusId,
          statusName: resolvedStatus ? resolvedStatus.statusName : 'RESOLVED',
        });
        setActionSuccess('Complaint marked as resolved.');
      }
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to save resolution.');
    } finally {
      setResolving(false);
    }
  };

  const handleStartEditResolution = () => {
    if (!resolution) return;
    setResolutionText(resolution.resolutionDescription);
    setResolutionImageUrl(resolution.resolutionImage || '');
    setEditingResolution(true);
    clearFeedback();
  };

  const handleDeleteComment = async (commentId: number) => {
    clearFeedback();
    setDeletingCommentId(commentId);
    try {
      await deleteComplaintComment(commentId);
      setComments((prev) => prev.filter((c) => c.commentId !== commentId));
      onIssueUpdated({
        ...issue,
        commentCount: Math.max(0, issue.commentCount - 1),
      });
      setActionSuccess('Comment removed.');
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete comment.');
    } finally {
      setDeletingCommentId(null);
    }
  };

  const handleDeleteIssue = async () => {
    clearFeedback();
    setDeletingIssue(true);
    try {
      await deleteComplaint(issue.issueId);
      onIssueDeleted(issue.issueId);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete complaint.');
      setDeletingIssue(false);
    }
  };

  const showNoOfficialsMessage =
    !officialSearchLoading &&
    officialQuery.trim().length > 0 &&
    officialSearchedQuery === officialQuery.trim() &&
    officialResults.length === 0;

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="complaint-detail-title"
    >
      <div className="modal-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div className="modal-eyebrow">Complaint #{issue.issueId}</div>
            <h2 id="complaint-detail-title" className="modal-title">
              {issue.title}
            </h2>
          </div>

          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close complaint details"
          >
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          {actionSuccess && (
            <div className="success-banner" role="status" style={{ marginBottom: 0 }}>
              <span>{actionSuccess}</span>
              <button
                type="button"
                className="banner-close-btn"
                onClick={() => setActionSuccess('')}
                aria-label="Dismiss success"
              >
                <X size={16} />
              </button>
            </div>
          )}

          {(actionError || detailsError) && (
            <div className="error-banner" role="alert" style={{ marginBottom: 0 }}>
              <span>{actionError || detailsError}</span>
            </div>
          )}

          <div className="badge-row">
            <span className="badge badge-info">{issue.statusName || 'Unknown Status'}</span>
            <span className="badge badge-neutral">Severity: {issue.severity}</span>
            <span
              className={`badge ${
                issue.visibility === 'PRIVATE' ? 'badge-private' : 'badge-public'
              }`}
            >
              {issue.visibility === 'PRIVATE' ? (
                <>
                  <EyeOff size={12} aria-hidden="true" /> Private
                </>
              ) : (
                <>
                  <Eye size={12} aria-hidden="true" /> Public
                </>
              )}
            </span>
            {issue.isTransitReport && (
              <span className="badge badge-transient">Transient User Report</span>
            )}
          </div>

          <div className="detail-section">
            <h3 className="detail-section-title">Description</h3>
            <p className="detail-description">{issue.description}</p>
          </div>

          <div className="detail-grid">
            <div className="detail-item">
              <span className="detail-label">Category</span>
              <span className="detail-value">{issue.categoryName || 'Uncategorized'}</span>
            </div>

            <div className="detail-item">
              <span className="detail-label">Territory</span>
              <span className="detail-value">{issue.territoryName || 'Unassigned'}</span>
            </div>

            <div className="detail-item">
              <span className="detail-label">Assigned Department</span>
              <span className="detail-value">
                {issue.departmentName || 'Not yet assigned'}
              </span>
            </div>

            <div className="detail-item">
              <span className="detail-label">Submitted By</span>
              <span className="detail-value">
                {issue.userFullName || 'Unknown Reporter'}
                {issue.userEmail ? ` (${issue.userEmail})` : ''}
              </span>
            </div>

            <div className="detail-item">
              <span className="detail-label">Submitted Date</span>
              <span className="detail-value">{formatDateTime(issue.createdAt)}</span>
            </div>

            <div className="detail-item">
              <span className="detail-label">Last Updated</span>
              <span className="detail-value">{formatDateTime(issue.updatedAt)}</span>
            </div>

            <div className="detail-item">
              <span className="detail-label">Location</span>
              <span className="detail-value detail-inline">
                <MapPin size={14} aria-hidden="true" />
                <span>
                  {issue.locationPoint || 'No address provided'}
                  {issue.latitude !== null && issue.longitude !== null
                    ? ` (${issue.latitude.toFixed(4)}, ${issue.longitude.toFixed(4)})`
                    : ''}
                </span>
              </span>
            </div>

            <div className="detail-item">
              <span className="detail-label">Community Activity</span>
              <span className="detail-value">
                {issue.upvoteCount} upvotes • {issue.commentCount} comments
              </span>
            </div>
          </div>

          {/* Admin Status & Severity Controls */}
          <form className="detail-section action-panel" onSubmit={handleSaveStatusAndSeverity}>
            <h3 className="detail-section-title">Update Status & Severity</h3>
            <div className="form-row-2">
              <div className="form-field">
                <label htmlFor="issue-status-select" className="form-label">
                  Status
                </label>
                <select
                  id="issue-status-select"
                  className="form-select"
                  value={hasSelectedValidStatus ? nextStatusId : ''}
                  onChange={(e) => setNextStatusId(e.target.value)}
                  disabled={savingIssue}
                >
                  {!hasSelectedValidStatus && (
                    <option value="">
                      {issue.statusName
                        ? `Current (${issue.statusName})`
                        : 'Select status...'}
                    </option>
                  )}
                  {statuses.map((s) => (
                    <option key={s.statusId} value={String(s.statusId)}>
                      {s.statusName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="issue-severity-select" className="form-label">
                  Severity
                </label>
                <select
                  id="issue-severity-select"
                  className="form-select"
                  value={nextSeverity}
                  onChange={(e) => setNextSeverity(e.target.value as ComplaintSeverity)}
                  disabled={savingIssue}
                >
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
              </div>
            </div>
            <div className="panel-actions">
              <button type="submit" className="btn-primary" disabled={savingIssue}>
                {savingIssue ? 'Saving...' : 'Save Status & Severity'}
              </button>
            </div>
          </form>

          {/* Department & Official Assignment */}
          <form className="detail-section action-panel" onSubmit={handleAssignDepartment}>
            <h3 className="detail-section-title detail-inline">
              <Building2 size={16} aria-hidden="true" />
              <span>Assign to Department</span>
            </h3>
            <div className="form-row-2">
              <div className="form-field">
                <label htmlFor="assign-dept-select" className="form-label">
                  Department <span className="required-mark">*</span>
                </label>
                <select
                  id="assign-dept-select"
                  className="form-select"
                  value={assignDepartmentId}
                  onChange={(e) => setAssignDepartmentId(e.target.value)}
                  disabled={assigning}
                >
                  <option value="">Select department...</option>
                  {departments.map((d) => (
                    <option key={d.departmentId} value={String(d.departmentId)}>
                      {d.departmentName}
                      {d.territoryName ? ` (${d.territoryName})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="assign-official-search" className="form-label">
                  Assign Official (Optional)
                </label>
                <input
                  id="assign-official-search"
                  type="text"
                  className="form-input"
                  placeholder="Search official by name..."
                  value={officialQuery}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setOfficialQuery(nextVal);
                    setSelectedOfficialId('');
                    if (!nextVal.trim()) {
                      setOfficialResults([]);
                      setOfficialSearchedQuery('');
                      setOfficialSearchLoading(false);
                    } else {
                      setOfficialSearchLoading(true);
                    }
                  }}
                  disabled={assigning}
                />
                {officialSearchLoading && (
                  <span className="detail-muted" style={{ marginTop: 4 }}>
                    Searching officials...
                  </span>
                )}
                {showNoOfficialsMessage && (
                  <span className="detail-muted" style={{ marginTop: 4 }}>
                    No matching officials found.
                  </span>
                )}
                {officialResults.length > 0 && (
                  <select
                    aria-label="Select official user"
                    className="form-select"
                    style={{ marginTop: 6 }}
                    value={selectedOfficialId}
                    onChange={(e) => setSelectedOfficialId(e.target.value)}
                  >
                    <option value="">Department queue (no specific official)</option>
                    {officialResults.map((u) => (
                      <option key={u.userId} value={String(u.userId)}>
                        {u.fullName} ({u.role})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
            <div className="panel-actions">
              <button type="submit" className="btn-primary" disabled={assigning}>
                {assigning ? 'Assigning...' : 'Assign Complaint'}
              </button>
            </div>

            {assignments.length > 0 && (
              <div className="history-list">
                <div className="detail-label">Assignment History</div>
                {assignments.map((a) => (
                  <div key={a.assignmentId} className="history-row">
                    <span>
                      <strong>{a.departmentName || 'Department'}</strong>
                      {a.assignedUserFullName ? ` → ${a.assignedUserFullName}` : ''}
                    </span>
                    <span className="detail-muted">{formatDateTime(a.assignedAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </form>

          {/* Moderation Review Controls */}
          <form className="detail-section action-panel" onSubmit={handleSaveModeration}>
            <h3 className="detail-section-title detail-inline">
              <ShieldAlert size={16} aria-hidden="true" />
              <span>Moderation Review</span>
            </h3>

            {detailsLoading ? (
              <p className="detail-muted">Loading moderation details...</p>
            ) : (
              <>
                {moderation && (
                  <div className="moderation-box" style={{ marginBottom: 12 }}>
                    <div className="detail-grid">
                      <div className="detail-item">
                        <span className="detail-label">Current Status</span>
                        <div>
                          <span
                            className={getModerationBadgeClass(
                              moderation.textModerationStatus
                            )}
                          >
                            {moderation.textModerationStatus}
                          </span>
                        </div>
                      </div>
                      <div className="detail-item">
                        <span className="detail-label">Toxicity / Spam</span>
                        <span className="detail-value">
                          {formatScore(moderation.toxicityScore)} /{' '}
                          {formatScore(moderation.spamScore)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                <div className="form-row-2">
                  <div className="form-field">
                    <label htmlFor="moderation-status-select" className="form-label">
                      Moderation Decision
                    </label>
                    <select
                      id="moderation-status-select"
                      className="form-select"
                      value={moderationStatus}
                      onChange={(e) =>
                        setModerationStatus(e.target.value as ModerationStatus)
                      }
                      disabled={savingModeration}
                    >
                      <option value="PENDING">PENDING</option>
                      <option value="APPROVED">APPROVED</option>
                      <option value="FLAGGED">FLAGGED</option>
                      <option value="REJECTED">REJECTED</option>
                    </select>
                  </div>

                  <div className="form-field" style={{ justifyContent: 'flex-end' }}>
                    <label className="checkbox-label">
                      <input
                        type="checkbox"
                        checked={privacyDetected}
                        onChange={(e) => setPrivacyDetected(e.target.checked)}
                        disabled={savingModeration}
                      />
                      <span>Privacy / PII Detected</span>
                    </label>
                  </div>
                </div>

                <div className="panel-actions">
                  <button
                    type="submit"
                    className="btn-secondary"
                    disabled={savingModeration}
                  >
                    {savingModeration ? 'Saving Review...' : 'Save Moderation Review'}
                  </button>
                </div>
              </>
            )}
          </form>

          {/* Resolution Section */}
          <div className="detail-section action-panel">
            <div
              className="action-group"
              style={{ justifyContent: 'space-between', marginBottom: 8 }}
            >
              <h3 className="detail-section-title detail-inline" style={{ margin: 0 }}>
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>Resolution</span>
              </h3>
              {resolution && !editingResolution && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={handleStartEditResolution}
                >
                  <Pencil size={14} aria-hidden="true" />
                  <span>Edit Resolution</span>
                </button>
              )}
            </div>

            {resolution && !editingResolution ? (
              <div className="moderation-box">
                <p className="detail-description">{resolution.resolutionDescription}</p>
                {isSafeHttpUrl(resolution.resolutionImage) && (
                  <div className="resolution-image-wrap">
                    <a
                      href={resolution.resolutionImage}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <img
                        src={resolution.resolutionImage}
                        alt={`Resolution proof for complaint #${issue.issueId}`}
                        className="resolution-image-preview"
                      />
                    </a>
                  </div>
                )}
                <div className="detail-muted" style={{ marginTop: 6 }}>
                  Resolved by {resolution.resolvedByUserName || 'Staff'} on{' '}
                  {formatDateTime(resolution.resolvedAt)}
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitResolution}>
                <div className="form-field">
                  <label htmlFor="resolution-description" className="form-label">
                    Resolution Summary <span className="required-mark">*</span>
                  </label>
                  <textarea
                    id="resolution-description"
                    className="form-textarea"
                    rows={2}
                    placeholder="Describe the action taken to resolve this complaint..."
                    value={resolutionText}
                    onChange={(e) => setResolutionText(e.target.value)}
                    disabled={resolving}
                  />
                </div>
                <div className="form-field" style={{ marginTop: 10 }}>
                  <label htmlFor="resolution-image-url" className="form-label">
                    Resolution Image URL (Optional)
                  </label>
                  <input
                    id="resolution-image-url"
                    type="url"
                    className="form-input"
                    placeholder="https://..."
                    value={resolutionImageUrl}
                    onChange={(e) => setResolutionImageUrl(e.target.value)}
                    disabled={resolving}
                  />
                </div>
                <div className="panel-actions" style={{ gap: 8 }}>
                  {editingResolution && (
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={resolving}
                      onClick={() => setEditingResolution(false)}
                    >
                      Cancel
                    </button>
                  )}
                  <button type="submit" className="btn-primary" disabled={resolving}>
                    {resolving
                      ? 'Saving...'
                      : editingResolution
                        ? 'Save Resolution'
                        : 'Mark as Resolved'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {images.length > 0 && (
            <div className="detail-section">
              <h3 className="detail-section-title">Attached Images ({images.length})</h3>
              <div className="image-list">
                {images.map((img) => (
                  <div key={img.imageId} className="image-card">
                    <img
                      src={img.imageUrl}
                      alt={img.originalFilename || `Complaint image ${img.imageId}`}
                      className="image-preview"
                    />
                    <div className="image-meta">
                      <span className={getModerationBadgeClass(img.moderationStatus)}>
                        {img.moderationStatus}
                      </span>
                      {img.isAnonymized && (
                        <span className="badge badge-neutral">Anonymized</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {comments.length > 0 && (
            <div className="detail-section">
              <h3 className="detail-section-title detail-inline">
                <MessageSquare size={16} aria-hidden="true" />
                <span>Comments ({comments.length})</span>
              </h3>
              <div className="history-list">
                {comments.map((c) => (
                  <div key={c.commentId} className="history-row">
                    <div>
                      <strong>{c.userFullName || 'User'}</strong>: {c.commentText}
                      <div className="detail-muted">{formatDateTime(c.createdAt)}</div>
                    </div>
                    <button
                      type="button"
                      className="btn-secondary btn-danger-outline"
                      disabled={deletingCommentId === c.commentId}
                      onClick={() => handleDeleteComment(c.commentId)}
                    >
                      {deletingCommentId === c.commentId ? 'Removing...' : 'Remove'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="detail-section danger-zone">
            {!confirmDelete ? (
              <button
                type="button"
                className="btn-secondary btn-danger-outline"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 size={14} aria-hidden="true" />
                <span>Delete Complaint</span>
              </button>
            ) : (
              <div className="action-group" style={{ justifyContent: 'space-between' }}>
                <span className="detail-muted">
                  Permanently delete complaint #{issue.issueId}?
                </span>
                <div className="action-group">
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={deletingIssue}
                    onClick={() => setConfirmDelete(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn-danger"
                    disabled={deletingIssue}
                    onClick={handleDeleteIssue}
                  >
                    {deletingIssue ? 'Deleting...' : 'Confirm Delete'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
