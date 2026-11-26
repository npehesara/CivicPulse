import React from 'react';
import { Building2, ClipboardList, Clock, MapPin } from 'lucide-react';
import {
  DASHBOARD_SUMMARY_MOCK,
  RECENT_ACTIVITY_MOCK,
  type RecentActivityItem,
} from './dashboardMockData';

const getStatusBadgeClass = (status: RecentActivityItem['status']) => {
  if (status === 'Pending') return 'badge badge-pending';
  if (status === 'In Progress') return 'badge badge-info';
  return 'badge badge-success';
};

export const Dashboard: React.FC = () => {
  const summaryCards = [
    {
      label: 'Total Complaints',
      value: DASHBOARD_SUMMARY_MOCK.totalComplaints,
      hint: 'All submitted civic issues',
      icon: ClipboardList,
      isWarning: false,
    },
    {
      label: 'Pending Complaints',
      value: DASHBOARD_SUMMARY_MOCK.pendingComplaints,
      hint: 'Awaiting department action',
      icon: Clock,
      isWarning: true,
    },
    {
      label: 'Registered Departments',
      value: DASHBOARD_SUMMARY_MOCK.registeredDepartments,
      hint: 'Active institutional profiles',
      icon: Building2,
      isWarning: false,
    },
    {
      label: 'Registered Territories',
      value: DASHBOARD_SUMMARY_MOCK.registeredTerritories,
      hint: 'Provinces and districts',
      icon: MapPin,
      isWarning: false,
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-heading">Admin Overview</h1>
          <p className="page-subheading">
            Monitor complaints, institutional departments, and territories across CivicPulse.
          </p>
        </div>
        <span className="demo-pill">Sample Preview Data</span>
      </div>

      <section className="stats-grid" aria-label="Platform Summary">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="stat-card">
              <div>
                <div className="stat-label">{card.label}</div>
                <div className="stat-value">{card.value}</div>
                <div className="stat-hint">{card.hint}</div>
              </div>
              <div className={`stat-icon ${card.isWarning ? 'warning' : ''}`} aria-hidden="true">
                <Icon size={20} />
              </div>
            </div>
          );
        })}
      </section>

      <section className="card" aria-label="Recent Activity">
        <div className="card-header">
          <div>
            <h2 className="card-title">Recent Activity</h2>
            <p className="card-subtitle">Latest complaint updates across territories</p>
          </div>
        </div>

        <div className="activity-list">
          {RECENT_ACTIVITY_MOCK.map((item) => (
            <div key={item.id} className="activity-item">
              <div className="activity-main">
                <div className="activity-title">{item.title}</div>
                <div className="activity-meta">Territory: {item.territory}</div>
              </div>
              <div className="activity-right">
                <span className={getStatusBadgeClass(item.status)}>{item.status}</span>
                <span className="activity-time">{item.timeAgo}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
