export interface DashboardSummaryMock {
  totalComplaints: number;
  pendingComplaints: number;
  registeredDepartments: number;
  registeredTerritories: number;
}

export interface RecentActivityItem {
  id: number;
  title: string;
  territory: string;
  status: 'Pending' | 'In Progress' | 'Resolved';
  timeAgo: string;
}

/**
 * Temporary UI mock data used for Step 1 Dashboard layout preview.
 * Real backend API data will be connected in later steps without altering backend logic.
 */
export const DASHBOARD_SUMMARY_MOCK: DashboardSummaryMock = {
  totalComplaints: 142,
  pendingComplaints: 28,
  registeredDepartments: 16,
  registeredTerritories: 34,
};

export const RECENT_ACTIVITY_MOCK: RecentActivityItem[] = [
  {
    id: 1,
    title: 'Broken streetlight near Galle Road junction',
    territory: 'Colombo',
    status: 'Pending',
    timeAgo: '15 mins ago',
  },
  {
    id: 2,
    title: 'Overflowing waste bin at Peradeniya Town',
    territory: 'Kandy',
    status: 'In Progress',
    timeAgo: '1 hour ago',
  },
  {
    id: 3,
    title: 'Damaged water main on Matara Main Street',
    territory: 'Matara',
    status: 'Pending',
    timeAgo: '3 hours ago',
  },
  {
    id: 4,
    title: 'Pothole repaired near Negombo Lagoon Road',
    territory: 'Gampaha',
    status: 'Resolved',
    timeAgo: 'Yesterday',
  },
  {
    id: 5,
    title: 'Blocked drainage canal reported in Galle Fort',
    territory: 'Galle',
    status: 'Pending',
    timeAgo: 'Yesterday',
  },
];
