import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { TerritoryItem, TerritoryPayload } from '../../types/territories';

interface TerritoryFormModalProps {
  initialTerritory: TerritoryItem | null;
  provinces: TerritoryItem[];
  defaultParentProvinceId?: number | null;
  childDistrictCount?: number;
  onSubmit: (payload: TerritoryPayload) => Promise<void>;
  onClose: () => void;
}

interface FormErrors {
  territoryName?: string;
  territoryType?: string;
  parentTerritoryId?: string;
}

export const TerritoryFormModal: React.FC<TerritoryFormModalProps> = ({
  initialTerritory,
  provinces,
  defaultParentProvinceId = null,
  childDistrictCount = 0,
  onSubmit,
  onClose,
}) => {
  const isEditing = Boolean(initialTerritory);
  const hasChildDistricts = childDistrictCount > 0;

  const initialType = initialTerritory?.territoryType
    ? initialTerritory.territoryType.toUpperCase()
    : defaultParentProvinceId
      ? 'DISTRICT'
      : 'PROVINCE';

  const [territoryName, setTerritoryName] = useState(
    initialTerritory?.territoryName || ''
  );
  const [territoryType, setTerritoryType] = useState<string>(initialType);
  const [parentTerritoryId, setParentTerritoryId] = useState<string>(
    initialTerritory?.parentTerritoryId
      ? String(initialTerritory.parentTerritoryId)
      : defaultParentProvinceId
        ? String(defaultParentProvinceId)
        : ''
  );
  const [boundaryGeometry, setBoundaryGeometry] = useState<string>(
    initialTerritory?.boundaryGeometry || ''
  );

  const [fieldErrors, setFieldErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const availableProvinces = provinces.filter(
    (p) => p.territoryId !== initialTerritory?.territoryId
  );

  const isProvince = territoryType.toUpperCase() === 'PROVINCE';
  const isDistrict = territoryType.toUpperCase() === 'DISTRICT';
  const hasLegacyCustomType =
    Boolean(initialTerritory?.territoryType) &&
    initialTerritory?.territoryType?.toUpperCase() !== 'PROVINCE' &&
    initialTerritory?.territoryType?.toUpperCase() !== 'DISTRICT';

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
    if (!territoryType.trim()) {
      errors.territoryType = 'Territory type is required.';
    }
    if (isDistrict && !parentTerritoryId) {
      errors.parentTerritoryId = 'Please select a parent Province for this District.';
    }
    return errors;
  };

  const handleTypeChange = (nextType: string) => {
    setTerritoryType(nextType);
    if (nextType.toUpperCase() === 'PROVINCE') {
      setParentTerritoryId('');
    }
    setFieldErrors((prev) => ({
      ...prev,
      territoryType: undefined,
      parentTerritoryId: undefined,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    const errors = validate();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    // Provinces never have a parent; optional boundaryGeometry can be provided as GeoJSON/text
    const payload: TerritoryPayload = {
      territoryName: territoryName.trim(),
      territoryType: territoryType.trim(),
      parentTerritoryId: isProvince
        ? null
        : parentTerritoryId
          ? Number(parentTerritoryId)
          : null,
      boundaryGeometry: boundaryGeometry.trim() || null,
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
      <div className="modal-dialog modal-dialog-sm" onClick={(e) => e.stopPropagation()}>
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

        <form onSubmit={handleSubmit} noValidate>
          <div className="modal-body">
            {submitError && (
              <div className="error-banner" role="alert" style={{ marginBottom: 0 }}>
                <span>{submitError}</span>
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
                placeholder={
                  isProvince ? 'e.g., Western Province' : 'e.g., Colombo'
                }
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
              <label htmlFor="territory-type" className="form-label">
                Territory Type <span className="required-mark">*</span>
              </label>
              <select
                id="territory-type"
                className={`form-select ${fieldErrors.territoryType ? 'input-error' : ''}`}
                value={territoryType}
                onChange={(e) => handleTypeChange(e.target.value)}
                disabled={submitting || hasChildDistricts}
              >
                <option value="PROVINCE">PROVINCE</option>
                <option value="DISTRICT">DISTRICT</option>
                {hasLegacyCustomType && initialTerritory?.territoryType && (
                  <option value={initialTerritory.territoryType}>
                    {initialTerritory.territoryType}
                  </option>
                )}
              </select>
              {hasChildDistricts && (
                <span className="detail-muted">
                  Type cannot be changed while {childDistrictCount} district
                  {childDistrictCount === 1 ? ' is' : 's are'} nested under this province.
                </span>
              )}
              {fieldErrors.territoryType && (
                <span className="field-error">{fieldErrors.territoryType}</span>
              )}
            </div>

            {!isProvince && (
              <div className="form-field">
                <label htmlFor="territory-parent" className="form-label">
                  Parent Province {isDistrict && <span className="required-mark">*</span>}
                </label>
                <select
                  id="territory-parent"
                  className={`form-select ${fieldErrors.parentTerritoryId ? 'input-error' : ''}`}
                  value={parentTerritoryId}
                  onChange={(e) => {
                    setParentTerritoryId(e.target.value);
                    if (fieldErrors.parentTerritoryId) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        parentTerritoryId: undefined,
                      }));
                    }
                  }}
                  disabled={submitting}
                >
                  <option value="">Select a Province...</option>
                  {availableProvinces.map((province) => (
                    <option
                      key={province.territoryId}
                      value={String(province.territoryId)}
                    >
                      {province.territoryName}
                    </option>
                  ))}
                </select>
                {fieldErrors.parentTerritoryId && (
                  <span className="field-error">{fieldErrors.parentTerritoryId}</span>
                )}
              </div>
            )}

            {isProvince && (
              <p className="detail-muted">
                Provinces sit at the top level of the territory hierarchy and do not have a
                parent territory.
              </p>
            )}

            <div className="form-field">
              <label htmlFor="territory-boundary" className="form-label">
                Boundary Geometry (Optional GeoJSON)
              </label>
              <textarea
                id="territory-boundary"
                className="form-textarea"
                rows={2}
                placeholder='Optional GeoJSON polygon or boundary data...'
                value={boundaryGeometry}
                onChange={(e) => setBoundaryGeometry(e.target.value)}
                disabled={submitting}
              />
            </div>
          </div>

          <div className="modal-footer">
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
                ? 'Saving...'
                : isEditing
                  ? 'Save Changes'
                  : 'Create Territory'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
