import React, { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type { DepartmentItem } from '../../types/departments';

interface DeleteDepartmentModalProps {
  department: DepartmentItem;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}

export const DeleteDepartmentModal: React.FC<DeleteDepartmentModalProps> = ({
  department,
  onConfirm,
  onClose,
}) => {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, deleting]);

  const handleConfirm = async () => {
    setError('');
    setDeleting(true);
    try {
      await onConfirm();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unable to delete this institution.';
      setError(message);
      setDeleting(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      onClick={() => {
        if (!deleting) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-dept-title"
    >
      <div className="modal-dialog modal-dialog-xs" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="detail-inline">
            <AlertTriangle size={20} style={{ color: 'var(--danger)' }} aria-hidden="true" />
            <h2 id="delete-dept-title" className="modal-title">
              Delete Institution
            </h2>
          </div>

          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            disabled={deleting}
            aria-label="Close confirmation"
          >
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          {error && (
            <div className="error-banner" role="alert" style={{ marginBottom: 0 }}>
              <span>{error}</span>
            </div>
          )}

          <p className="detail-description">
            Are you sure you want to delete{' '}
            <strong>{department.departmentName}</strong>
            {department.territoryName ? ` (${department.territoryName})` : ''}?
          </p>
          <p className="detail-muted">
            This action cannot be undone. Deletion may fail if complaints or assignments are
            currently linked to this institution.
          </p>
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn-secondary"
            onClick={onClose}
            disabled={deleting}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn-danger"
            onClick={handleConfirm}
            disabled={deleting}
          >
            {deleting ? 'Deleting...' : 'Delete Institution'}
          </button>
        </div>
      </div>
    </div>
  );
};
