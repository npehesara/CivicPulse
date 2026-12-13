import React, { useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff, Lock, X } from 'lucide-react';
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
  territoryId?: string;
  email?: string;
  officialPassword?: string;
  confirmPassword?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;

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

  const [officialPassword, setOfficialPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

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
        setOfficialPassword('');
        setConfirmPassword('');
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, submitting]);

  const handleSafeClose = () => {
    if (submitting) return;
    setOfficialPassword('');
    setConfirmPassword('');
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
    if (!isEditing) {
      if (!officialPassword) {
        errors.officialPassword = 'Official portal password is required.';
      } else if (!officialPassword.trim()) {
        errors.officialPassword = 'Password cannot be blank or whitespace only.';
      } else if (officialPassword.length < MIN_PASSWORD_LENGTH) {
        errors.officialPassword = `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
      }
      if (!confirmPassword) {
        errors.confirmPassword = 'Please confirm the portal password.';
      } else if (officialPassword !== confirmPassword) {
        errors.confirmPassword = 'Passwords do not match.';
      }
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
      ...(!isEditing && officialPassword ? { officialPassword } : {}),
    };

    try {
      await onSubmit(payload);
      setOfficialPassword('');
      setConfirmPassword('');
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
                  <span>Department Portal Account (OFFICIAL)</span>
                </div>

                <div className="form-field">
                  <label htmlFor="dept-password" className="form-label">
                    Official Portal Password <span className="required-mark">*</span>
                  </label>
                  <div className="password-input-wrap">
                    <input
                      id="dept-password"
                      type={showPassword ? 'text' : 'password'}
                      className={`form-input with-toggle ${fieldErrors.officialPassword ? 'input-error' : ''}`}
                      placeholder="Minimum 8 characters"
                      autoComplete="new-password"
                      value={officialPassword}
                      onChange={(e) => {
                        setOfficialPassword(e.target.value);
                        if (fieldErrors.officialPassword) {
                          setFieldErrors((prev) => ({ ...prev, officialPassword: undefined }));
                        }
                      }}
                      disabled={submitting}
                      required
                    />
                    <button
                      type="button"
                      className="password-toggle-btn"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                      disabled={submitting}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  {fieldErrors.officialPassword && (
                    <span className="field-error">{fieldErrors.officialPassword}</span>
                  )}
                </div>

                <div className="form-field">
                  <label htmlFor="dept-confirm-password" className="form-label">
                    Confirm Password <span className="required-mark">*</span>
                  </label>
                  <div className="password-input-wrap">
                    <input
                      id="dept-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      className={`form-input with-toggle ${fieldErrors.confirmPassword ? 'input-error' : ''}`}
                      placeholder="Re-enter portal password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (fieldErrors.confirmPassword) {
                          setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                        }
                      }}
                      disabled={submitting}
                      required
                    />
                    <button
                      type="button"
                      className="password-toggle-btn"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      aria-pressed={showConfirmPassword}
                      disabled={submitting}
                    >
                      {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  {fieldErrors.confirmPassword && (
                    <span className="field-error">{fieldErrors.confirmPassword}</span>
                  )}
                </div>
              </div>
            ) : (
              <p className="detail-muted">
                Portal account status:{' '}
                <strong>
                  {initialDepartment?.hasAccount ? 'Provisioned' : 'Not Provisioned'}
                </strong>
                . Use the &ldquo;{initialDepartment?.hasAccount ? 'Reset Password' : 'Provision Password'}&rdquo; action in the table to manage portal login credentials.
              </p>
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
