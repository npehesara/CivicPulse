import React, { useState } from 'react';
import { AlertTriangle, Bell, Check, CheckCheck, MapPin, X } from 'lucide-react';
import type { IssueResponse, NotificationResponse } from '../types';
import { formatRelativeTime } from '../utils';

export interface PopupAlert {
  id: string;
  title: string;
  message: string;
  issueId: number | null;
  severity?: string;
  location?: string | null;
  createdAt: string;
  backendNotificationId?: number;
}

interface NotificationCenterProps {
  notifications: NotificationResponse[];
  popupAlerts: PopupAlert[];
  onDismissPopup: (id: string) => void;
  onMarkRead: (notificationId: number) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onOpenIssueById: (issueId: number) => void;
  recentIssues: IssueResponse[];
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  notifications,
  popupAlerts,
  onDismissPopup,
  onMarkRead,
  onMarkAllRead,
  onOpenIssueById,
  recentIssues,
}) => {
  const [open, setOpen] = useState(false);

  const unreadBackendCount = notifications.filter((n) => !n.isRead).length;
  const totalBadgeCount = unreadBackendCount > 0 ? unreadBackendCount : popupAlerts.length;

  return (
    <>
      <div className="notif-bell-wrap">
        <button
          type="button"
          className="btn-icon-bell"
          onClick={() => setOpen((prev) => !prev)}
          aria-label="Toggle notifications"
          aria-expanded={open}
        >
          <Bell size={18} />
          {totalBadgeCount > 0 && (
            <span className="notif-badge">{totalBadgeCount > 99 ? '99+' : totalBadgeCount}</span>
          )}
        </button>

        {open && (
          <div className="notif-dropdown" role="dialog" aria-label="Department notifications">
            <div className="notif-dropdown-header">
              <div>
                <strong>Notifications</strong>
                <span className="notif-sub">
                  {unreadBackendCount} unread &middot; {recentIssues.length} active department reports
                </span>
              </div>
              {unreadBackendCount > 0 && (
                <button
                  type="button"
                  className="btn-text-sm"
                  onClick={() => void onMarkAllRead()}
                >
                  <CheckCheck size={14} />
                  <span>Mark all read</span>
                </button>
              )}
            </div>

            <div className="notif-dropdown-list">
              {notifications.length === 0 && recentIssues.length === 0 ? (
                <div className="notif-empty">No notifications yet.</div>
              ) : (
                <>
                  {notifications.map((item) => (
                    <div
                      key={`notif-${item.notificationId}`}
                      className={`notif-item ${item.isRead ? 'read' : 'unread'}`}
                    >
                      <div
                        className="notif-item-body"
                        onClick={() => {
                          if (item.issueId) {
                            onOpenIssueById(item.issueId);
                            setOpen(false);
                          }
                          if (!item.isRead) {
                            void onMarkRead(item.notificationId);
                          }
                        }}
                      >
                        <div className="notif-item-title">
                          <span>{item.title}</span>
                          <small>{formatRelativeTime(item.createdAt)}</small>
                        </div>
                        <p className="notif-item-msg">{item.message}</p>
                      </div>
                      {!item.isRead && (
                        <button
                          type="button"
                          className="notif-mark-btn"
                          title="Mark as read"
                          onClick={() => void onMarkRead(item.notificationId)}
                        >
                          <Check size={14} />
                        </button>
                      )}
                    </div>
                  ))}

                  {recentIssues.slice(0, 5).map((issue) => (
                    <div
                      key={`recent-issue-${issue.issueId}`}
                      className="notif-item issue-alert"
                      onClick={() => {
                        onOpenIssueById(issue.issueId);
                        setOpen(false);
                      }}
                    >
                      <div className="notif-item-body">
                        <div className="notif-item-title">
                          <span>Report: {issue.title}</span>
                          <small>{formatRelativeTime(issue.createdAt)}</small>
                        </div>
                        <p className="notif-item-msg">
                          Reported by {issue.userFullName || 'Citizen'} &middot; {issue.severity}
                          {issue.locationPoint ? ` · ${issue.locationPoint}` : ''}
                        </p>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Live Pop-up Toast Alerts when users report new problems */}
      {popupAlerts.length > 0 && (
        <div className="popup-toast-stack" aria-live="polite" aria-label="New problem alerts">
          {popupAlerts.map((alert) => (
            <div key={alert.id} className="popup-toast" role="alert">
              <div className="popup-toast-icon">
                <AlertTriangle size={18} />
              </div>
              <div className="popup-toast-content">
                <div className="popup-toast-header">
                  <strong>{alert.title}</strong>
                  {alert.severity && (
                    <span className={`sev-pill sev-${alert.severity.toLowerCase()}`}>
                      {alert.severity}
                    </span>
                  )}
                </div>
                <p className="popup-toast-msg">{alert.message}</p>
                {alert.location && (
                  <div className="popup-toast-loc">
                    <MapPin size={12} />
                    <span>{alert.location}</span>
                  </div>
                )}
                <div className="popup-toast-actions">
                  {alert.issueId && (
                    <button
                      type="button"
                      className="btn-toast-view"
                      onClick={() => {
                        onOpenIssueById(alert.issueId as number);
                        if (alert.backendNotificationId) {
                          void onMarkRead(alert.backendNotificationId);
                        }
                        onDismissPopup(alert.id);
                      }}
                    >
                      Inspect Report
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-toast-dismiss"
                    onClick={() => {
                      if (alert.backendNotificationId) {
                        void onMarkRead(alert.backendNotificationId);
                      }
                      onDismissPopup(alert.id);
                    }}
                  >
                    Dismiss
                  </button>
                </div>
              </div>
              <button
                type="button"
                className="popup-toast-close"
                aria-label="Close notification"
                onClick={() => onDismissPopup(alert.id)}
              >
                <X size={15} />
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
};
