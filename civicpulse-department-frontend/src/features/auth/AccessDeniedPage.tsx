import React, { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import {
  getUser,
  getUserRoles,
  hasRole,
  isAuthenticated,
  logout,
  switchAccount,
} from './authService';

export const AccessDeniedPage: React.FC = () => {
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState('');

  if (!isAuthenticated()) {
    return <Navigate to="/login" replace />;
  }

  if (hasRole('OFFICIAL')) {
    return <Navigate to="/" replace />;
  }

  const user = getUser();
  const roles = getUserRoles().map((r) => r.replace(/^ROLE_/, ''));

  const handleSwitchAccount = async () => {
    try {
      setSwitching(true);
      setError('');
      await switchAccount();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to switch accounts';
      setError(message);
      setSwitching(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo danger" aria-hidden="true">
          <ShieldAlert size={28} />
        </div>
        <h1 className="auth-title">Access Denied</h1>
        <p className="auth-subtitle">
          {user?.fullName || user?.sub ? (
            <>
              Signed in as <strong>{user.fullName || user.sub}</strong>
              {roles.length > 0 ? ` (${roles.join(', ')})` : ''}.{' '}
            </>
          ) : null}
          Only Department Official (<code>OFFICIAL</code>) accounts can access the CivicPulse
          Department Portal.
        </p>

        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}

        <div className="auth-actions">
          <button
            type="button"
            onClick={handleSwitchAccount}
            disabled={switching}
            className="auth-btn-primary"
          >
            <RefreshCw size={16} aria-hidden="true" />
            <span>{switching ? 'Redirecting...' : 'Switch Account'}</span>
          </button>

          <button
            type="button"
            onClick={logout}
            disabled={switching}
            className="auth-btn-danger"
          >
            <LogOut size={16} aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
};
