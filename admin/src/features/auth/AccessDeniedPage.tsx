import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { logout } from './authService';

export const AccessDeniedPage: React.FC = () => {
  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo danger" aria-hidden="true">
          <ShieldAlert size={28} />
        </div>
        <h1 className="auth-title">Access Denied</h1>
        <p className="auth-subtitle">
          Your account does not have Administrator permissions to access the CivicPulse Admin Panel.
        </p>
        <div className="auth-actions">
          <button type="button" onClick={logout} className="auth-btn-danger">
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
};
