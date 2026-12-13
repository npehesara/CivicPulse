import React, { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type { TerritoryItem } from '../../types/territories';

interface DeleteTerritoryModalProps {
  territory: TerritoryItem;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}

export const DeleteTerritoryModal: React.FC<DeleteTerritoryModalProps> = ({
  territory,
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
        err instanceof Error ? err.message : 'Unable to delete this territory.';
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
      aria-labelledby="delete-territory-title"
    >
      <div className="modal-dialog modal-dialog-xs" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="detail-inline">
            <AlertTriangle size={20} style={{ color: 'var(--danger)' }} aria-hidden="true" />
            <h2 id="delete-territory-title" className="modal-title">
              Delete Territory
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
            <strong>{territory.territoryName}</strong>?
          </p>
          <p className="detail-muted">
            Deletion will be blocked by the server if this territory is referenced by
            existing issues, departments, users, or legacy child territories.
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
            {deleting ? 'Deleting...' : 'Delete Territory'}
          </button>
        </div>
      </div>
    </div>
  );
};
