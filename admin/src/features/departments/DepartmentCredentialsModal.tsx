import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, X } from 'lucide-react';
import type { DepartmentItem } from '../../types/departments';

interface DepartmentCredentialsModalProps {
  department: DepartmentItem;
  onSubmit: (departmentId: number, password: string) => Promise<void>;
  onClose: () => void;
}

interface FormErrors {
  password?: string;
  confirmPassword?: string;
}

const MIN_PASSWORD_LENGTH = 8;

export const DepartmentCredentialsModal: React.FC<DepartmentCredentialsModalProps> = ({
  department,
  onSubmit,
  onClose,
}) => {
  const isReset = department.hasAccount;

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        setPassword('');
        setConfirmPassword('');
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, submitting]);

  const handleSafeClose = () => {
    if (submitting) return;
    setPassword('');
    setConfirmPassword('');
    onClose();
  };

  const validate = (): FormErrors => {
    const errors: FormErrors = {};
    if (!password) {
      errors.password = 'New portal password is required.';
    } else if (!password.trim()) {
      errors.password = 'Password cannot be blank or whitespace only.';
    } else if (password.length < MIN_PASSWORD_LENGTH) {
      errors.password = `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
    }
    if (!confirmPassword) {
      errors.confirmPassword = 'Please confirm the new password.';
    } else if (password !== confirmPassword) {
      errors.confirmPassword = 'Passwords do not match.';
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

    try {
      await onSubmit(department.departmentId, password);
      setPassword('');
      setConfirmPassword('');
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to update department credentials.';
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
      aria-labelledby="credentials-modal-title"
    >
      <div className="modal-dialog modal-dialog-xs" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div className="modal-eyebrow">Portal Credentials</div>
            <h2 id="credentials-modal-title" className="modal-title">
              {isReset ? 'Reset Portal Password' : 'Provision Portal Account'}
            </h2>
          </div>

          <button
            type="button"
            className="modal-close-btn"
            onClick={handleSafeClose}
            disabled={submitting}
            aria-label="Close credentials modal"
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

            <p className="detail-muted">
              Set the <code>OFFICIAL</code> portal login password for{' '}
              <strong>{department.departmentName}</strong>. Passwords are hashed securely on the
              server and never stored in plain text.
            </p>

            <div className="form-field">
              <label htmlFor="cred-password" className="form-label">
                {isReset ? 'New Portal Password' : 'Portal Password'}{' '}
                <span className="required-mark">*</span>
              </label>
              <div className="password-input-wrap">
                <input
                  id="cred-password"
                  type={showPassword ? 'text' : 'password'}
                  className={`form-input with-toggle ${fieldErrors.password ? 'input-error' : ''}`}
                  placeholder="Minimum 8 characters"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) {
                      setFieldErrors((prev) => ({ ...prev, password: undefined }));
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
              {fieldErrors.password && (
                <span className="field-error">{fieldErrors.password}</span>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="cred-confirm-password" className="form-label">
                Confirm Password <span className="required-mark">*</span>
              </label>
              <div className="password-input-wrap">
                <input
                  id="cred-confirm-password"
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
              <KeyRound size={15} aria-hidden="true" />
              <span>
                {submitting
                  ? 'Saving...'
                  : isReset
                    ? 'Reset Password'
                    : 'Provision Account'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
