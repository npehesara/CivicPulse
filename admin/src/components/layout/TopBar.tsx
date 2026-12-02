import React from 'react';
import { useLocation } from 'react-router-dom';
import { LogOut, Menu } from 'lucide-react';
import { getUser, logout } from '../../features/auth/authService';

interface TopBarProps {
  onMenuClick: () => void;
}

const pageTitles: Record<string, string> = {
  '/': 'Dashboard',
  '/complaints': 'Complaints Monitoring',
  '/departments': 'Institutional Profiles',
  '/territories': 'Territories',
};

export const TopBar: React.FC<TopBarProps> = ({ onMenuClick }) => {
  const location = useLocation();
  const user = getUser();
  const displayName = user?.fullName || user?.sub || 'Administrator';
  const initials =
    displayName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part: string) => part[0]?.toUpperCase() || '')
      .join('') || 'AD';

  const currentTitle = pageTitles[location.pathname] || 'CivicPulse Admin';

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="mobile-menu-btn"
          onClick={onMenuClick}
          aria-label="Open navigation menu"
        >
          <Menu size={22} />
        </button>
        <h2 className="topbar-title">{currentTitle}</h2>
      </div>

      <div className="topbar-actions">
        <div className="user-menu-btn" aria-label="Signed in administrator">
          <div className="user-avatar" aria-hidden="true">
            {initials}
          </div>
          <div className="user-meta">
            <span className="user-name">{displayName}</span>
            <span className="user-role">Administrator</span>
          </div>
        </div>

        <button
          type="button"
          onClick={logout}
          className="signout-btn"
          aria-label="Sign out"
        >
          <LogOut size={16} aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>
    </header>
  );
};
