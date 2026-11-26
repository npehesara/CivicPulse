import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { handleCallback } from './authService';

export const OAuthCallbackPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState('');

  useEffect(() => {
    const processCallback = async () => {
      const code = searchParams.get('code');
      const state = searchParams.get('state');
      const errorParam = searchParams.get('error');

      if (errorParam) {
        setError(searchParams.get('error_description') || 'Access denied');
        return;
      }

      if (!code || !state) {
        setError('Invalid callback parameters');
        return;
      }

      try {
        await handleCallback(code, state);
        navigate('/', { replace: true });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to complete authentication';
        setError(message);
      }
    };

    processCallback();
  }, [navigate, searchParams]);

  if (error) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <div className="auth-logo danger" aria-hidden="true">
            <ShieldAlert size={28} />
          </div>
          <h1 className="auth-title">Sign In Failed</h1>
          <p className="auth-subtitle">{error}</p>
          <div className="auth-actions">
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="auth-btn-primary"
            >
              Return to Login
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-spinner" aria-hidden="true" />
        <h1 className="auth-title">Signing You In</h1>
        <p className="auth-subtitle">Completing secure OAuth verification...</p>
      </div>
    </div>
  );
};
