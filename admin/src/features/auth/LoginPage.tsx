import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Eye, Lock, ShieldCheck } from 'lucide-react';
import { env } from '../../config/env';
import {
  enableDevPreview,
  hasRole,
  isAuthenticated,
  startLogin,
} from './authService';

export const LoginPage: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  if (isAuthenticated()) {
    return <Navigate to={hasRole('ADMIN') ? '/' : '/access-denied'} replace />;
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

  const handleDevPreview = () => {
    enableDevPreview();
    navigate('/', { replace: true });
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo" aria-hidden="true">
          <ShieldCheck size={28} />
        </div>

        <h1 className="auth-title">CivicPulse Admin</h1>
        <p className="auth-subtitle">
          Sign in with your administrator account to monitor complaints, institutional profiles, and
          territories.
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
            <span>{loading ? 'Redirecting to Sign In...' : 'Sign In with CivicPulse'}</span>
          </button>

          {import.meta.env.DEV && (
            <button
              type="button"
              onClick={handleDevPreview}
              className="auth-btn-secondary"
            >
              <Eye size={16} aria-hidden="true" />
              <span>Preview Admin UI (Dev Mode)</span>
            </button>
          )}
        </div>

        <p className="auth-footer">
          Secured by OAuth 2.1 with PKCE
          {import.meta.env.DEV ? ' • Dev preview uses sample UI data only' : ''}
        </p>
      </div>
    </div>
  );
};
