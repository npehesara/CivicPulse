import React, { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type { TerritoryItem } from '../../types/territories';

interface DeleteTerritoryModalProps {
  territory: TerritoryItem;
  childDistrictCount: number;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}

export const DeleteTerritoryModal: React.FC<DeleteTerritoryModalProps> = ({
  territory,
  childDistrictCount,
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

          {childDistrictCount > 0 && (
            <div className="warning-banner" role="alert">
              <AlertTriangle size={16} aria-hidden="true" style={{ flexShrink: 0 }} />
              <span>
                Warning: This province currently contains{' '}
                <strong>{childDistrictCount}</strong> district
                {childDistrictCount === 1 ? '' : 's'}. You may need to reassign or delete
                its districts before the database will allow deleting this province.
              </span>
            </div>
          )}

          <p className="detail-description">
            Are you sure you want to delete{' '}
            <strong>{territory.territoryName}</strong> (
            {territory.territoryType || 'TERRITORY'})?
            {territory.parentTerritoryName
              ? ` Parent: ${territory.parentTerritoryName}.`
              : ''}
          </p>

          <p className="detail-muted">
            This action cannot be undone. Deletion will also be blocked by the server if
            complaints, departments, or users are linked to this territory.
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
