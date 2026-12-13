import React, { useEffect, useState } from 'react';
import { ExternalLink, KeyRound, RefreshCw, X } from 'lucide-react';
import type { DepartmentItem } from '../../types/departments';

interface DepartmentCredentialsModalProps {
  department: DepartmentItem;
  initialLaunchUrl?: string;
  onLaunchHostedPage: (departmentId: number) => Promise<string>;
  onDone: () => void;
  onClose: () => void;
}

export const DepartmentCredentialsModal: React.FC<DepartmentCredentialsModalProps> = ({
  department,
  initialLaunchUrl,
  onLaunchHostedPage,
  onDone,
  onClose,
}) => {
  const isReset = department.hasAccount;
  const [launching, setLaunching] = useState(false);
  const [launchUrl, setLaunchUrl] = useState(initialLaunchUrl || '');
  const [error, setError] = useState('');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !launching) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, launching]);

  const handleLaunch = async () => {
    if (launching) return;
    setError('');
    setLaunching(true);
    try {
      const url = await onLaunchHostedPage(department.departmentId);
      setLaunchUrl(url);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to generate hosted password setup link.'
      );
    } finally {
      setLaunching(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      onClick={() => !launching && onClose()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="credentials-modal-title"
    >
      <div className="modal-dialog modal-dialog-xs" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div className="modal-eyebrow">Hosted Portal Security</div>
            <h2 id="credentials-modal-title" className="modal-title">
              {isReset ? 'Reset Department Password' : 'Set Initial Password'}
            </h2>
          </div>

          <button
            type="button"
            className="modal-close-btn"
            onClick={() => !launching && onClose()}
            disabled={launching}
            aria-label="Close password setup modal"
          >
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          {error && (
            <div className="error-banner" role="alert" style={{ marginBottom: 12 }}>
              <span>{error}</span>
            </div>
          )}

          <p className="detail-muted">
            {isReset
              ? `Open the secure CivicPulse hosted page to reset the OFFICIAL portal password for `
              : `Open the secure CivicPulse hosted page to set the initial OFFICIAL portal password for `}
            <strong>{department.departmentName}</strong>.
          </p>

          <p className="detail-muted" style={{ marginBottom: 0 }}>
            Passwords are entered directly on the backend server using a single-use expiring
            ticket and are never visible to or transmitted through the Admin frontend.
          </p>

          {launchUrl && (
            <div className="success-banner" role="status" style={{ marginTop: 12, marginBottom: 0 }}>
              <span>
                Hosted password page opened in a new tab. Complete the form there, then click{' '}
                <strong>Done</strong>.{' '}
                <a
                  href={launchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ fontWeight: 600, textDecoration: 'underline' }}
                >
                  Open again
                </a>
              </span>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn-secondary"
            onClick={onClose}
            disabled={launching}
          >
            Cancel
          </button>
          {launchUrl ? (
            <button
              type="button"
              className="btn-primary"
              onClick={onDone}
              disabled={launching}
            >
              <RefreshCw size={15} aria-hidden="true" />
              <span>Done &amp; Refresh</span>
            </button>
          ) : (
            <button
              type="button"
              className="btn-primary"
              onClick={handleLaunch}
              disabled={launching}
            >
              <KeyRound size={15} aria-hidden="true" />
              <span>
                {launching
                  ? 'Generating Link...'
                  : isReset
                    ? 'Open Reset Password Page'
                    : 'Open Password Setup Page'}
              </span>
              <ExternalLink size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
