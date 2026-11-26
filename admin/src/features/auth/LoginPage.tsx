import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, Lock, ShieldCheck } from 'lucide-react';
import { enableDevPreview, startLogin } from './authService';

export const LoginPage: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleLogin = async () => {
    try {
      setLoading(true);
      setError('');
      await startLogin();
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

        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}

        <div className="auth-actions">
          <button
            type="button"
            onClick={handleLogin}
            disabled={loading}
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
