import React, { useEffect, useState } from 'react';
import { AlertTriangle, Info, Trash2, X } from 'lucide-react';
import { TerritoryBoundaryMap } from './TerritoryBoundaryMap';
import {
  classifyBoundary,
  isLegacyBoundingBoxJson,
  parseValidGeoJsonGeometry,
} from './geoJsonUtils';
import type { TerritoryItem, TerritoryPayload } from '../../types/territories';

interface TerritoryFormModalProps {
  initialTerritory: TerritoryItem | null;
  onSubmit: (payload: TerritoryPayload) => Promise<void>;
  onRequestDelete?: (territory: TerritoryItem) => void;
  onClose: () => void;
}

interface FormErrors {
  territoryName?: string;
  boundaryGeometry?: string;
}

export const TerritoryFormModal: React.FC<TerritoryFormModalProps> = ({
  initialTerritory,
  onSubmit,
  onRequestDelete,
  onClose,
}) => {
  const isEditing = Boolean(initialTerritory);

  const initialBoundaryStatus = classifyBoundary(initialTerritory?.boundaryGeometry);
  const hadLegacyBoundary =
    isEditing && initialBoundaryStatus === 'legacy_or_invalid';
  const hadLegacyBoundingBox =
    isEditing && isLegacyBoundingBoxJson(initialTerritory?.boundaryGeometry);

  const [territoryName, setTerritoryName] = useState(
    initialTerritory?.territoryName || ''
  );
  // Never load legacy bounding-box or invalid JSON into the GeoJSON editor as valid geometry
  const [boundaryGeometry, setBoundaryGeometry] = useState<string | null>(
    initialBoundaryStatus === 'valid'
      ? initialTerritory?.boundaryGeometry ?? null
      : null
  );
  const [hasModifiedBoundary, setHasModifiedBoundary] = useState(false);
  const [clearBoundary, setClearBoundary] = useState(false);

  // New territories start inactive; existing territories keep their current flag unless toggled
  const [isActive, setIsActive] = useState<boolean>(
    initialTerritory ? Boolean(initialTerritory.isActive) : false
  );

  const [fieldErrors, setFieldErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, submitting]);

  const validate = (): FormErrors => {
    const errors: FormErrors = {};
    if (!territoryName.trim()) {
      errors.territoryName = 'Territory name is required.';
    }

    const hasValidGeoJson = Boolean(parseValidGeoJsonGeometry(boundaryGeometry));
    if (hasModifiedBoundary && !clearBoundary && boundaryGeometry !== null && !hasValidGeoJson) {
      errors.boundaryGeometry =
        'Drawn boundary is invalid, collinear, or self-intersecting. Please fix or clear the polygon before saving.';
    } else if (isActive && !hasValidGeoJson) {
      errors.boundaryGeometry =
        hadLegacyBoundary && !hasModifiedBoundary
          ? 'Draw a valid polygon on the map before activating this legacy territory.'
          : 'Active territories must have a valid drawn GeoJSON Polygon or MultiPolygon boundary.';
    }

    return errors;
  };

  const handleBoundaryChange = (nextGeoJson: string | null) => {
    setBoundaryGeometry(nextGeoJson);
    setHasModifiedBoundary(true);
    setClearBoundary(nextGeoJson === null);
    if (fieldErrors.boundaryGeometry) {
      setFieldErrors((prev) => ({ ...prev, boundaryGeometry: undefined }));
    }
  };

  const handleActiveToggle = (nextActive: boolean) => {
    setIsActive(nextActive);
    if (!nextActive && fieldErrors.boundaryGeometry) {
      setFieldErrors((prev) => ({ ...prev, boundaryGeometry: undefined }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitError('');

    const errors = validate();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    // Stage 2A flat model: omit parentTerritoryId completely.
    // On edit, only replace or clear boundaryGeometry when explicitly modified;
    // name/status-only edits send boundaryGeometry=null + clearBoundary=false so the
    // backend preserves existing (including legacy) boundary_geometry.
    const payload: TerritoryPayload = {
      territoryName: territoryName.trim(),
      territoryType: initialTerritory?.territoryType?.trim() || 'CUSTOM',
      boundaryGeometry: isEditing
        ? clearBoundary
          ? null
          : hasModifiedBoundary
            ? boundaryGeometry?.trim() || null
            : null
        : boundaryGeometry?.trim() || null,
      clearBoundary: isEditing ? clearBoundary : false,
      isActive,
    };

    try {
      await onSubmit(payload);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to save territory.';
      setSubmitError(message);
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      onClick={() => {
        if (!submitting) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="territory-form-title"
    >
      <div className="modal-dialog modal-dialog-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div className="modal-eyebrow">Territory Management</div>
            <h2 id="territory-form-title" className="modal-title">
              {isEditing ? 'Edit Territory' : 'Add Territory'}
            </h2>
          </div>

          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close form"
          >
            <X size={20} />
          </button>
        </div>

        <form className="modal-form" onSubmit={handleSubmit} noValidate>
          <div className="modal-body">
            {submitError && (
              <div className="error-banner" role="alert" style={{ marginBottom: 0 }}>
                <span>{submitError}</span>
              </div>
            )}

            {initialTerritory?.parentTerritoryName && (
              <div className="info-banner" role="note">
                <Info size={16} aria-hidden="true" style={{ flexShrink: 0 }} />
                <span>
                  Legacy parent record detected ({initialTerritory.parentTerritoryName}).
                  CivicPulse uses a flat territory model; saving preserves legacy
                  references on the server without modifying parent links.
                </span>
              </div>
            )}

            {hadLegacyBoundary && !hasModifiedBoundary && (
              <div className="warning-banner" role="alert">
                <AlertTriangle size={16} aria-hidden="true" style={{ flexShrink: 0 }} />
                <span>
                  {hadLegacyBoundingBox
                    ? 'This territory uses a legacy bounding-box boundary. '
                    : 'This territory has a legacy or invalid boundary format. '}
                  Editing only the name preserves the existing boundary record; draw a
                  valid polygon on the map before activating it.
                </span>
              </div>
            )}

            <div className="form-field">
              <label htmlFor="territory-name" className="form-label">
                Territory Name <span className="required-mark">*</span>
              </label>
              <input
                id="territory-name"
                type="text"
                className={`form-input ${fieldErrors.territoryName ? 'input-error' : ''}`}
                placeholder="e.g., Unawatuna Zone or Central Metro"
                value={territoryName}
                onChange={(e) => {
                  setTerritoryName(e.target.value);
                  if (fieldErrors.territoryName) {
                    setFieldErrors((prev) => ({ ...prev, territoryName: undefined }));
                  }
                }}
                disabled={submitting}
                required
              />
              {fieldErrors.territoryName && (
                <span className="field-error">{fieldErrors.territoryName}</span>
              )}
            </div>

            <div className="form-field">
              <div className="territory-status-row">
                <div>
                  <label
                    htmlFor="territory-active-toggle"
                    className="form-label"
                    style={{ marginBottom: 2 }}
                  >
                    Territory Status
                  </label>
                  <span className="detail-muted">
                    Only active territories with a valid drawn boundary participate in GPS issue lookup.
                  </span>
                </div>
                <label className="territory-toggle-label" htmlFor="territory-active-toggle">
                  <input
                    id="territory-active-toggle"
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => handleActiveToggle(e.target.checked)}
                    disabled={submitting}
                  />
                  <span className={`badge ${isActive ? 'badge-success' : 'badge-pending'}`}>
                    {isActive ? 'Active' : 'Inactive'}
                  </span>
                </label>
              </div>
            </div>

            <div className="form-field">
              <label className="form-label">
                Boundary Geometry {isActive && <span className="required-mark">*</span>}
              </label>
              <TerritoryBoundaryMap
                value={boundaryGeometry}
                onChange={handleBoundaryChange}
                disabled={submitting}
              />
              {fieldErrors.boundaryGeometry && (
                <span className="field-error">{fieldErrors.boundaryGeometry}</span>
              )}
            </div>
          </div>

          <div className={`modal-footer ${isEditing && onRequestDelete ? 'modal-footer-split' : ''}`}>
            {isEditing && initialTerritory && onRequestDelete && (
              <button
                type="button"
                className="btn-secondary btn-danger-outline"
                onClick={() => onRequestDelete(initialTerritory)}
                disabled={submitting}
              >
                <Trash2 size={14} aria-hidden="true" />
                <span>Delete</span>
              </button>
            )}
            <div className="action-group">
              <button
                type="button"
                className="btn-secondary"
                onClick={onClose}
                disabled={submitting}
              >
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={submitting}>
                {submitting
                  ? isEditing
                    ? 'Updating...'
                    : 'Saving...'
                  : isEditing
                    ? 'Update Territory'
                    : 'Save Territory'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
