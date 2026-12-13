import React, { useEffect, useMemo, useState } from 'react';
import { KeyRound, Lock, X } from 'lucide-react';
import type { TerritoryOption } from '../../types/complaints';
import type { DepartmentItem, DepartmentPayload } from '../../types/departments';

interface DepartmentFormModalProps {
  initialDepartment: DepartmentItem | null;
  territories: TerritoryOption[];
  onSubmit: (payload: DepartmentPayload) => Promise<void>;
  onResetPassword?: (department: DepartmentItem) => void;
  onClose: () => void;
}

interface FormErrors {
  departmentName?: string;
  territoryId?: string;
  email?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const DepartmentFormModal: React.FC<DepartmentFormModalProps> = ({
  initialDepartment,
  territories,
  onSubmit,
  onResetPassword,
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

  const sortedTerritories = useMemo(
    () =>
      [...territories].sort((a, b) =>
        a.territoryName.localeCompare(b.territoryName)
      ),
    [territories]
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, submitting]);

  const handleSafeClose = () => {
    if (submitting) return;
    onClose();
  };

  const validate = (): FormErrors => {
    const errors: FormErrors = {};
    if (!departmentName.trim()) {
      errors.departmentName = 'Department name is required.';
    }
    if (!territoryId) {
      errors.territoryId = 'Please select a territory.';
    }
    const trimmedEmail = email.trim();
    if (trimmedEmail && !EMAIL_REGEX.test(trimmedEmail)) {
      errors.email = 'Please enter a valid email address.';
    }
    return errors;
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

    const payload: DepartmentPayload = {
      departmentName: departmentName.trim(),
      description: description.trim() || null,
      contactNumber: contactNumber.trim() || null,
      email: email.trim() || null,
      territoryId: Number(territoryId),
    };

    try {
      await onSubmit(payload);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to save department.';
      setSubmitError(message);
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      onClick={handleSafeClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="department-form-title"
    >
      <div className="modal-dialog modal-dialog-sm" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div className="modal-eyebrow">Department Management</div>
            <h2 id="department-form-title" className="modal-title">
              {isEditing ? 'Edit Department' : 'Create Department'}
            </h2>
          </div>

          <button
            type="button"
            className="modal-close-btn"
            onClick={handleSafeClose}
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
                Department Name <span className="required-mark">*</span>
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
                Territory <span className="required-mark">*</span>
              </label>
              <select
                id="dept-territory"
                className={`form-select ${fieldErrors.territoryId ? 'input-error' : ''}`}
                value={territoryId}
                onChange={(e) => {
                  setTerritoryId(e.target.value);
                  if (fieldErrors.territoryId) {
                    setFieldErrors((prev) => ({ ...prev, territoryId: undefined }));
                  }
                }}
                disabled={submitting}
              >
                <option value="">Select a Territory...</option>
                {sortedTerritories.map((t) => (
                  <option key={t.territoryId} value={String(t.territoryId)}>
                    {t.territoryName}
                  </option>
                ))}
              </select>
              {fieldErrors.territoryId && (
                <span className="field-error">{fieldErrors.territoryId}</span>
              )}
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

            {!isEditing ? (
              <div className="credentials-box">
                <div className="credentials-box-header">
                  <Lock size={15} aria-hidden="true" />
                  <span>Hosted Portal Password Setup</span>
                </div>
                <p className="detail-muted" style={{ margin: 0 }}>
                  Passwords are never entered in the Admin portal. After creating this
                  department, the secure CivicPulse password setup page will open so you can
                  configure its initial <code>OFFICIAL</code> login password directly on the
                  server.
                </p>
              </div>
            ) : (
              <div className="credentials-box">
                <div className="credentials-box-header">
                  <Lock size={15} aria-hidden="true" />
                  <span>Portal Account &amp; Password</span>
                </div>
                <p className="detail-muted" style={{ margin: '0 0 10px' }}>
                  Account status:{' '}
                  <strong>
                    {initialDepartment?.hasAccount ? 'Account Linked' : 'Not Provisioned'}
                  </strong>
                  . Saving ordinary details will not reset the department password.
                </p>
                {initialDepartment && onResetPassword && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => onResetPassword(initialDepartment)}
                    disabled={submitting}
                  >
                    <KeyRound size={15} aria-hidden="true" />
                    <span>
                      {initialDepartment.hasAccount
                        ? 'Reset Department Password'
                        : 'Set Initial Password'}
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn-secondary"
              onClick={handleSafeClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting
                ? 'Saving...'
                : isEditing
                  ? 'Save Changes'
                  : 'Create Department'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
