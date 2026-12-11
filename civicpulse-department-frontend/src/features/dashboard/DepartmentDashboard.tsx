import React, { useEffect, useState } from 'react';
import { Building2, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import { getUser, getUserRoles, logout, switchAccount } from '../auth/authService';
import { apiClient } from '../../services/apiClient';

interface UserProfileSummary {
  userId: number;
  fullName: string;
  email: string;
  role: string;
  territoryName?: string | null;
}

export const DepartmentDashboard: React.FC = () => {
  const user = getUser();
  const roles = getUserRoles().map((r) => r.replace(/^ROLE_/, ''));
  const [profile, setProfile] = useState<UserProfileSummary | null>(null);
  const [profileError, setProfileError] = useState('');

  useEffect(() => {
    let active = true;
    apiClient('/api/users/me')
      .then((data) => {
        if (active) {
          setProfile(data as UserProfileSummary);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setProfileError(err instanceof Error ? err.message : 'Failed to load profile');
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const displayName = user?.departmentName || profile?.fullName || user?.fullName || 'Department';

  return (
    <div className="portal-shell">
      <header className="portal-header">
        <div className="portal-brand">
          <div className="portal-logo" aria-hidden="true">
            <Building2 size={22} />
          </div>
          <div>
            <div className="portal-title">CivicPulse Department Portal</div>
            <div className="portal-subtitle">{displayName}</div>
          </div>
        </div>

        <div className="portal-actions">
          <button type="button" onClick={() => void switchAccount()} className="btn-secondary">
            <RefreshCw size={15} aria-hidden="true" />
            <span>Switch Account</span>
          </button>
          <button type="button" onClick={logout} className="btn-danger">
            <LogOut size={15} aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      <main className="portal-main">
        <section className="status-card">
          <div className="status-badge">
            <ShieldCheck size={16} aria-hidden="true" />
            <span>Authenticated via OAuth 2.1 + PKCE</span>
          </div>

          <h1 className="status-heading">Welcome, {displayName}</h1>
          <p className="status-description">
            Your department session is active and authorized to access protected CivicPulse APIs.
          </p>

          <dl className="details-grid">
            <div className="detail-item">
              <dt>Department</dt>
              <dd>{user?.departmentName || profile?.fullName || '—'}</dd>
            </div>
            <div className="detail-item">
              <dt>Account Email</dt>
              <dd>{profile?.email || user?.sub || '—'}</dd>
            </div>
            <div className="detail-item">
              <dt>Role</dt>
              <dd>{roles.join(', ') || 'OFFICIAL'}</dd>
            </div>
            <div className="detail-item">
              <dt>Territory</dt>
              <dd>{profile?.territoryName || 'All / Unassigned'}</dd>
            </div>
          </dl>

          {profileError && (
            <div className="auth-error" role="alert">
              Could not fetch live profile from <code>/api/users/me</code>: {profileError}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
