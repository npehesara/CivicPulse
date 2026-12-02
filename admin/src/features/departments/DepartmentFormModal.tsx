import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { TerritoryOption } from '../../types/complaints';
import type { DepartmentItem, DepartmentPayload } from '../../types/departments';

interface DepartmentFormModalProps {
  initialDepartment: DepartmentItem | null;
  territories: TerritoryOption[];
  onSubmit: (payload: DepartmentPayload) => Promise<void>;
  onClose: () => void;
}

interface FormErrors {
  departmentName?: string;
  email?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const DepartmentFormModal: React.FC<DepartmentFormModalProps> = ({
  initialDepartment,
  territories,
  onSubmit,
  onClose,
}) => {
  const isEditing = Boolean(initialDepartment);

  const [departmentName, setDepartmentName] = useState(
    initialDepartment?.departmentName || ''
  );
  const [description, setDescription] = useState(
    initialDepartment?.description || ''
  );
  const [contactNumber, setContactNumber] = useState(
    initialDepartment?.contactNumber || ''
  );
  const [email, setEmail] = useState(initialDepartment?.email || '');
  const [territoryId, setTerritoryId] = useState(
    initialDepartment?.territoryId ? String(initialDepartment.territoryId) : ''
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
    if (!departmentName.trim()) {
      errors.departmentName = 'Department / institution name is required.';
    }
    const trimmedEmail = email.trim();
    if (trimmedEmail && !EMAIL_REGEX.test(trimmedEmail)) {
      errors.email = 'Please enter a valid email address.';
    }
    return errors;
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

    const payload: DepartmentPayload = {
      departmentName: departmentName.trim(),
      description: description.trim() || null,
      contactNumber: contactNumber.trim() || null,
      email: email.trim() || null,
      territoryId: territoryId ? Number(territoryId) : null,
    };

    try {
      await onSubmit(payload);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to save institution profile.';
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
      aria-labelledby="department-form-title"
    >
      <div className="modal-dialog modal-dialog-sm" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div className="modal-eyebrow">Institutional Profile</div>
            <h2 id="department-form-title" className="modal-title">
              {isEditing ? 'Edit Institution' : 'Add Institution'}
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
              <label htmlFor="dept-name" className="form-label">
                Institution / Department Name <span className="required-mark">*</span>
              </label>
              <input
                id="dept-name"
                type="text"
                className={`form-input ${fieldErrors.departmentName ? 'input-error' : ''}`}
                placeholder="e.g., Road Development Authority"
                value={departmentName}
                onChange={(e) => {
                  setDepartmentName(e.target.value);
                  if (fieldErrors.departmentName) {
                    setFieldErrors((prev) => ({ ...prev, departmentName: undefined }));
                  }
                }}
                disabled={submitting}
                required
              />
              {fieldErrors.departmentName && (
                <span className="field-error">{fieldErrors.departmentName}</span>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="dept-territory" className="form-label">
                Territory
              </label>
              <select
                id="dept-territory"
                className="form-select"
                value={territoryId}
                onChange={(e) => setTerritoryId(e.target.value)}
                disabled={submitting}
              >
                <option value="">No Territory Assigned</option>
                {territories
                  .filter((t) => (t.territoryType || '').toUpperCase() !== 'PROVINCE')
                  .map((t) => (
                    <option key={t.territoryId} value={String(t.territoryId)}>
                      {t.territoryName}
                      {t.parentTerritoryName ? ` (${t.parentTerritoryName})` : ''}
                    </option>
                  ))}
                {territories.some(
                  (t) => (t.territoryType || '').toUpperCase() === 'PROVINCE'
                ) && (
                  <optgroup label="Provinces">
                    {territories
                      .filter((t) => (t.territoryType || '').toUpperCase() === 'PROVINCE')
                      .map((t) => (
                        <option key={t.territoryId} value={String(t.territoryId)}>
                          {t.territoryName}
                        </option>
                      ))}
                  </optgroup>
                )}
              </select>
            </div>

            <div className="form-row-2">
              <div className="form-field">
                <label htmlFor="dept-contact" className="form-label">
                  Contact Number
                </label>
                <input
                  id="dept-contact"
                  type="text"
                  className="form-input"
                  placeholder="e.g., 0112860860"
                  value={contactNumber}
                  onChange={(e) => setContactNumber(e.target.value)}
                  disabled={submitting}
                />
              </div>

              <div className="form-field">
                <label htmlFor="dept-email" className="form-label">
                  Email Address
                </label>
                <input
                  id="dept-email"
                  type="email"
                  className={`form-input ${fieldErrors.email ? 'input-error' : ''}`}
                  placeholder="e.g., info@department.gov.lk"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) {
                      setFieldErrors((prev) => ({ ...prev, email: undefined }));
                    }
                  }}
                  disabled={submitting}
                />
                {fieldErrors.email && (
                  <span className="field-error">{fieldErrors.email}</span>
                )}
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="dept-description" className="form-label">
                Description
              </label>
              <textarea
                id="dept-description"
                className="form-textarea"
                rows={3}
                placeholder="Brief summary of responsibilities..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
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
                  : 'Create Institution'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
