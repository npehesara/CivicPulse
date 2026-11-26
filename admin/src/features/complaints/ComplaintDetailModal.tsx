import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, MapPin, ShieldAlert, X } from 'lucide-react';
import { fetchComplaintImages, fetchComplaintModeration } from './complaintsService';
import type { IssueImageInfo, IssueItem, ModerationInfo, ModerationStatus } from '../../types/complaints';

interface ComplaintDetailModalProps {
  issue: IssueItem;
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

export const ComplaintDetailModal: React.FC<ComplaintDetailModalProps> = ({
  issue,
  onClose,
}) => {
  const [moderation, setModeration] = useState<ModerationInfo | null>(null);
  const [moderationLoading, setModerationLoading] = useState(true);
  const [images, setImages] = useState<IssueImageInfo[]>([]);

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      fetchComplaintModeration(issue.issueId),
      fetchComplaintImages(issue.issueId),
    ]).then(([modResult, imgResult]) => {
      if (cancelled) return;
      setModeration(modResult);
      setImages(imgResult);
      setModerationLoading(false);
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

          <div className="detail-section">
            <h3 className="detail-section-title detail-inline">
              <ShieldAlert size={16} aria-hidden="true" />
              <span>Moderation Information (Read-Only)</span>
            </h3>

            {moderationLoading ? (
              <p className="detail-muted">Loading moderation details...</p>
            ) : moderation ? (
              <div className="moderation-box">
                <div className="detail-grid">
                  <div className="detail-item">
                    <span className="detail-label">Text Moderation Status</span>
                    <div>
                      <span className={getModerationBadgeClass(moderation.textModerationStatus)}>
                        {moderation.textModerationStatus}
                      </span>
                    </div>
                  </div>

                  <div className="detail-item">
                    <span className="detail-label">Privacy Detected</span>
                    <span className="detail-value">
                      {moderation.privacyDetected ? 'Yes (Flagged for privacy)' : 'No'}
                    </span>
                  </div>

                  <div className="detail-item">
                    <span className="detail-label">Toxicity Score</span>
                    <span className="detail-value">
                      {formatScore(moderation.toxicityScore)}
                    </span>
                  </div>

                  <div className="detail-item">
                    <span className="detail-label">Spam Score</span>
                    <span className="detail-value">{formatScore(moderation.spamScore)}</span>
                  </div>
                </div>
              </div>
            ) : (
              <p className="detail-muted">
                Moderation information is currently unavailable for this complaint.
              </p>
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
        </div>
      </div>
    </div>
  );
};
