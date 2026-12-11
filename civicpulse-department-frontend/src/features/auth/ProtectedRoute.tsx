import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  canRestoreSession,
  hasRefreshToken,
  hasRole,
  isAuthenticated,
  refreshAccessToken,
} from './authService';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requireOfficial?: boolean;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  requireOfficial = true,
}) => {
  const needsRefresh = !isAuthenticated() && hasRefreshToken();
  const [refreshing, setRefreshing] = useState(needsRefresh);
  const [refreshFailed, setRefreshFailed] = useState(false);

  useEffect(() => {
    if (!needsRefresh) {
      return;
    }

    let active = true;
    refreshAccessToken()
      .then(() => {
        if (active) {
          setRefreshing(false);
        }
      })
      .catch(() => {
        if (active) {
          setRefreshFailed(true);
          setRefreshing(false);
        }
      });

    return () => {
      active = false;
    };
  }, [needsRefresh]);

  if (refreshing) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <div className="auth-spinner" aria-hidden="true" />
          <h1 className="auth-title">Restoring Session</h1>
          <p className="auth-subtitle">Refreshing your department credentials...</p>
        </div>
      </div>
    );
  }

  if (refreshFailed || !canRestoreSession() || !isAuthenticated()) {
    return <Navigate to="/login" replace />;
  }

  if (requireOfficial && !hasRole('OFFICIAL')) {
    return <Navigate to="/access-denied" replace />;
  }

  return <>{children}</>;
};
