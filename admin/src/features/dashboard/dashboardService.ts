import { apiClient } from '../../services/apiClient';
import { getAccessToken, isDevPreviewActive } from '../auth/authService';
import {
  DASHBOARD_SUMMARY_MOCK,
  RECENT_ACTIVITY_MOCK,
  type RecentActivityItem,
} from './dashboardMockData';
import type { IssueItem, PageResponse, StatusOption } from '../../types/complaints';
import type { DepartmentItem } from '../../types/departments';
import type { TerritoryItem } from '../../types/territories';

export type StatusBucket = 'pending' | 'active' | 'resolved' | 'custom';

export interface StatusMetric {
  statusId: number;
  statusName: string;
  count: number;
  bucket: StatusBucket;
}

export interface DashboardSummary {
  totalComplaints: number;
  pendingComplaints: number;
  inProgressComplaints: number;
  resolvedComplaints: number;
  customStatusComplaints: number;
  registeredDepartments: number;
  registeredTerritories: number;
  provinceCount: number;
  districtCount: number;
  statusBreakdown: StatusMetric[];
}

export interface DashboardData {
  summary: DashboardSummary;
  recentIssues: IssueItem[];
  mockActivities: RecentActivityItem[];
  isPreview: boolean;
}

const shouldUseDevMock = () => !getAccessToken() && isDevPreviewActive();

const classifyStatusName = (statusName: string): StatusBucket => {
  const normalized = statusName.trim().toUpperCase();
  if (
    normalized === 'RESOLVED' ||
    normalized === 'CLOSED' ||
    normalized === 'COMPLETED' ||
    normalized.includes('RESOLV') ||
    normalized.includes('CLOSE') ||
    normalized.includes('COMPLET')
  ) {
    return 'resolved';
  }
  if (
    normalized === 'ASSIGNED' ||
    normalized === 'IN_PROGRESS' ||
    normalized === 'INVESTIGATING' ||
    normalized === 'DISPATCHED' ||
    normalized.includes('PROGRESS') ||
    normalized.includes('ASSIGN')
  ) {
    return 'active';
  }
  if (
    normalized === 'REPORTED' ||
    normalized === 'PENDING' ||
    normalized === 'UNDER_REVIEW' ||
    normalized === 'NEW' ||
    normalized === 'OPEN' ||
    normalized.includes('PEND') ||
    normalized.includes('REPORT') ||
    normalized.includes('REVIEW')
  ) {
    return 'pending';
  }
  return 'custom';
};

export const fetchDashboardData = async (): Promise<DashboardData> => {
  if (shouldUseDevMock()) {
    return {
      summary: {
        totalComplaints: DASHBOARD_SUMMARY_MOCK.totalComplaints,
        pendingComplaints: DASHBOARD_SUMMARY_MOCK.pendingComplaints,
        inProgressComplaints: 0,
        resolvedComplaints: 0,
        customStatusComplaints: 0,
        registeredDepartments: DASHBOARD_SUMMARY_MOCK.registeredDepartments,
        registeredTerritories: DASHBOARD_SUMMARY_MOCK.registeredTerritories,
        provinceCount: 9,
        districtCount: 25,
        statusBreakdown: [],
      },
      recentIssues: [],
      mockActivities: RECENT_ACTIVITY_MOCK,
      isPreview: true,
    };
  }

  const [recentPage, statuses, departments, territories] = await Promise.all([
    apiClient('/api/issues?page=0&size=5&sortBy=createdAt&sortDir=desc') as Promise<
      PageResponse<IssueItem>
    >,
    apiClient('/api/statuses') as Promise<StatusOption[]>,
    apiClient('/api/departments') as Promise<DepartmentItem[]>,
    apiClient('/api/territories') as Promise<TerritoryItem[]>,
  ]);

  const statusBreakdown: StatusMetric[] = await Promise.all(
    statuses.map(async (status) => {
      const page = (await apiClient(
        `/api/issues?statusId=${status.statusId}&page=0&size=1`
      )) as PageResponse<IssueItem>;
      return {
        statusId: status.statusId,
        statusName: status.statusName,
        count: page.totalElements,
        bucket: classifyStatusName(status.statusName),
      };
    })
  );

  let pendingComplaints = 0;
  let inProgressComplaints = 0;
  let resolvedComplaints = 0;
  let customStatusComplaints = 0;

  for (const item of statusBreakdown) {
    if (item.bucket === 'pending') pendingComplaints += item.count;
    else if (item.bucket === 'active') inProgressComplaints += item.count;
    else if (item.bucket === 'resolved') resolvedComplaints += item.count;
    else customStatusComplaints += item.count;
  }

  const provinceCount = territories.filter(
    (t) => (t.territoryType || '').toUpperCase() === 'PROVINCE'
  ).length;
  const districtCount = territories.filter(
    (t) => (t.territoryType || '').toUpperCase() === 'DISTRICT'
  ).length;

  return {
    summary: {
      totalComplaints: recentPage.totalElements,
      pendingComplaints,
      inProgressComplaints,
      resolvedComplaints,
      customStatusComplaints,
      registeredDepartments: departments.length,
      registeredTerritories: territories.length,
      provinceCount,
      districtCount,
      statusBreakdown,
    },
    recentIssues: recentPage.content,
    mockActivities: [],
    isPreview: false,
  };
};
