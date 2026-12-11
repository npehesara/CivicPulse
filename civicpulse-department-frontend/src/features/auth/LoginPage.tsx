import React, { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Building2, Lock } from 'lucide-react';
import { env } from '../../config/env';
import { hasRole, isAuthenticated, startLogin } from './authService';

export const LoginPage: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (isAuthenticated()) {
    return <Navigate to={hasRole('OFFICIAL') ? '/' : '/access-denied'} replace />;
  }

  const handleLogin = async () => {
    try {
      setLoading(true);
      setError('');
      await startLogin({ promptLogin: true });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to start sign in';
      setError(message);
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo" aria-hidden="true">
          <Building2 size={28} />
        </div>

        <span className="auth-badge">CivicPulse Official</span>
        <h1 className="auth-title">Department Portal</h1>
        <p className="auth-subtitle">
          Sign in through the CivicPulse authentication server with your department credentials to
          manage assigned civic issues.
        </p>

        {!env.isBackendConfigured && (
          <div className="auth-error" role="alert">
            Backend API URL is not configured. Set <code>VITE_API_BASE_URL</code> before deploying.
          </div>
        )}

        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}

        <div className="auth-actions">
          <button
            type="button"
            onClick={handleLogin}
            disabled={loading || !env.isBackendConfigured}
            className="auth-btn-primary"
          >
            <Lock size={16} aria-hidden="true" />
            <span>{loading ? 'Redirecting to Sign In...' : 'Sign In to Department Portal'}</span>
          </button>
        </div>

        <p className="auth-footer">Secured by OAuth 2.1 with PKCE (S256) &middot; OpenID Connect</p>
      </div>
    </div>
  );
};
