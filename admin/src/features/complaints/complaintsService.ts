import { apiClient } from '../../services/apiClient';
import { getAccessToken, isDevPreviewActive } from '../auth/authService';
import type {
  CategoryOption,
  IssueImageInfo,
  IssueItem,
  IssueQueryFilters,
  ModerationInfo,
  PageResponse,
  StatusOption,
  TerritoryOption,
} from '../../types/complaints';

const shouldUseDevMock = () => !getAccessToken() && isDevPreviewActive();

// Sample data used ONLY during offline Dev Preview Mode (when no backend OAuth token exists)
const MOCK_TERRITORIES: TerritoryOption[] = [
  { territoryId: 1, territoryName: 'Colombo', territoryType: 'DISTRICT', parentTerritoryId: 100, parentTerritoryName: 'Western Province' },
  { territoryId: 2, territoryName: 'Gampaha', territoryType: 'DISTRICT', parentTerritoryId: 100, parentTerritoryName: 'Western Province' },
  { territoryId: 4, territoryName: 'Kandy', territoryType: 'DISTRICT', parentTerritoryId: 101, parentTerritoryName: 'Central Province' },
  { territoryId: 7, territoryName: 'Galle', territoryType: 'DISTRICT', parentTerritoryId: 102, parentTerritoryName: 'Southern Province' },
  { territoryId: 8, territoryName: 'Matara', territoryType: 'DISTRICT', parentTerritoryId: 102, parentTerritoryName: 'Southern Province' },
];

const MOCK_CATEGORIES: CategoryOption[] = [
  { categoryId: 1, categoryName: 'Roads & Infrastructure', description: 'Potholes, broken roads, street lighting' },
  { categoryId: 2, categoryName: 'Waste Management', description: 'Garbage collection and overflowing bins' },
  { categoryId: 3, categoryName: 'Water & Drainage', description: 'Leaks, floods, and blocked drains' },
];

const MOCK_STATUSES: StatusOption[] = [
  { statusId: 1, statusName: 'REPORTED', description: 'Issue reported by citizen' },
  { statusId: 2, statusName: 'ASSIGNED', description: 'Assigned to department' },
  { statusId: 3, statusName: 'IN_PROGRESS', description: 'Work in progress' },
  { statusId: 4, statusName: 'RESOLVED', description: 'Resolved by department' },
];

const MOCK_ISSUES: IssueItem[] = [
  {
    issueId: 101,
    title: 'Broken streetlight near Galle Road junction',
    description: 'Three streetlamps along the pedestrian crossing have been out for four nights, making the intersection unsafe for pedestrians and cyclists.',
    latitude: 6.8935,
    longitude: 79.8558,
    locationPoint: 'Galle Road, Bambalapitiya',
    visibility: 'PUBLIC',
    severity: 'HIGH',
    isTransitReport: false,
    createdAt: '2026-11-26T08:45:00',
    updatedAt: '2026-11-26T08:45:00',
    userId: 12,
    userFullName: 'Nimali Perera',
    userEmail: 'nimali.p@example.com',
    categoryId: 1,
    categoryName: 'Roads & Infrastructure',
    territoryId: 1,
    territoryName: 'Colombo',
    departmentId: 1,
    departmentName: 'Colombo Municipal Engineering',
    statusId: 1,
    statusName: 'REPORTED',
    upvoteCount: 14,
    commentCount: 3,
  },
  {
    issueId: 102,
    title: 'Overflowing waste bin at Peradeniya bus stand',
    description: 'Public garbage containers near the main bus halt have not been cleared since Tuesday and are spilling onto the walkway.',
    latitude: 7.2695,
    longitude: 80.5944,
    locationPoint: 'Peradeniya Town Center',
    visibility: 'PUBLIC',
    severity: 'MEDIUM',
    isTransitReport: true,
    createdAt: '2026-11-25T16:20:00',
    updatedAt: '2026-11-25T18:10:00',
    userId: 19,
    userFullName: 'Kasun Silva',
    userEmail: 'kasun.s@example.com',
    categoryId: 2,
    categoryName: 'Waste Management',
    territoryId: 4,
    territoryName: 'Kandy',
    departmentId: 3,
    departmentName: 'Kandy Solid Waste Unit',
    statusId: 3,
    statusName: 'IN_PROGRESS',
    upvoteCount: 8,
    commentCount: 2,
  },
  {
    issueId: 103,
    title: 'Unsafe exposed wiring near school gate',
    description: 'Submitted privately due to proximity to a primary school entrance. Loose overhead service cable hanging low over the footpath.',
    latitude: 5.9485,
    longitude: 80.5353,
    locationPoint: 'Matara Main Street',
    visibility: 'PRIVATE',
    severity: 'CRITICAL',
    isTransitReport: false,
    createdAt: '2026-11-25T11:05:00',
    updatedAt: '2026-11-25T12:00:00',
    userId: 27,
    userFullName: 'Dilshan Jayawardena',
    userEmail: 'dilshan.j@example.com',
    categoryId: 1,
    categoryName: 'Roads & Infrastructure',
    territoryId: 8,
    territoryName: 'Matara',
    departmentId: null,
    departmentName: null,
    statusId: 1,
    statusName: 'REPORTED',
    upvoteCount: 1,
    commentCount: 0,
  },
  {
    issueId: 104,
    title: 'Blocked stormwater drain flooding side lane',
    description: 'Heavy rain caused water to back up across the entire lane near the railway crossing.',
    latitude: 6.0329,
    longitude: 80.2168,
    locationPoint: 'Galle Fort Approach Road',
    visibility: 'PUBLIC',
    severity: 'HIGH',
    isTransitReport: true,
    createdAt: '2026-11-24T09:15:00',
    updatedAt: '2026-11-24T15:30:00',
    userId: 31,
    userFullName: 'Tharushi Fernando',
    userEmail: 'tharushi.f@example.com',
    categoryId: 3,
    categoryName: 'Water & Drainage',
    territoryId: 7,
    territoryName: 'Galle',
    departmentId: 4,
    departmentName: 'Southern Drainage Board',
    statusId: 2,
    statusName: 'ASSIGNED',
    upvoteCount: 22,
    commentCount: 5,
  },
  {
    issueId: 105,
    title: 'Pothole repaired near Negombo Lagoon Road',
    description: 'Deep pothole near the bridge approach has been patched and resurfaced.',
    latitude: 7.2008,
    longitude: 79.8358,
    locationPoint: 'Negombo Lagoon Road',
    visibility: 'PUBLIC',
    severity: 'LOW',
    isTransitReport: false,
    createdAt: '2026-11-23T14:40:00',
    updatedAt: '2026-11-24T17:00:00',
    userId: 44,
    userFullName: 'Amaya Wickramasinghe',
    userEmail: 'amaya.w@example.com',
    categoryId: 1,
    categoryName: 'Roads & Infrastructure',
    territoryId: 2,
    territoryName: 'Gampaha',
    departmentId: 2,
    departmentName: 'Road Development Authority',
    statusId: 4,
    statusName: 'RESOLVED',
    upvoteCount: 19,
    commentCount: 4,
  },
];

const MOCK_MODERATION: Record<number, ModerationInfo> = {
  101: {
    moderationId: 1,
    toxicityScore: 0.02,
    spamScore: 0.04,
    privacyDetected: false,
    textModerationStatus: 'APPROVED',
    reviewedBy: null,
    reviewedAt: null,
    createdAt: '2026-11-26T08:45:00',
    issueId: 101,
  },
  102: {
    moderationId: 2,
    toxicityScore: 0.05,
    spamScore: 0.08,
    privacyDetected: false,
    textModerationStatus: 'PENDING',
    reviewedBy: null,
    reviewedAt: null,
    createdAt: '2026-11-25T16:20:00',
    issueId: 102,
  },
  103: {
    moderationId: 3,
    toxicityScore: 0.14,
    spamScore: 0.03,
    privacyDetected: true,
    textModerationStatus: 'FLAGGED',
    reviewedBy: null,
    reviewedAt: null,
    createdAt: '2026-11-25T11:05:00',
    issueId: 103,
  },
};

export const fetchComplaintFilterOptions = async (): Promise<{
  territories: TerritoryOption[];
  categories: CategoryOption[];
  statuses: StatusOption[];
}> => {
  if (shouldUseDevMock()) {
    return {
      territories: MOCK_TERRITORIES,
      categories: MOCK_CATEGORIES,
      statuses: MOCK_STATUSES,
    };
  }

  const [territories, categories, statuses] = await Promise.all([
    apiClient('/api/territories') as Promise<TerritoryOption[]>,
    apiClient('/api/categories') as Promise<CategoryOption[]>,
    apiClient('/api/statuses') as Promise<StatusOption[]>,
  ]);

  return { territories, categories, statuses };
};

export const fetchComplaints = async (
  filters: IssueQueryFilters
): Promise<PageResponse<IssueItem>> => {
  if (shouldUseDevMock()) {
    const keyword = filters.keyword?.trim().toLowerCase() || '';
    const filtered = MOCK_ISSUES.filter((issue) => {
      if (
        keyword &&
        !issue.title.toLowerCase().includes(keyword) &&
        !issue.description.toLowerCase().includes(keyword)
      ) {
        return false;
      }
      if (filters.statusId && String(issue.statusId) !== filters.statusId) return false;
      if (filters.categoryId && String(issue.categoryId) !== filters.categoryId) return false;
      if (filters.territoryId && String(issue.territoryId) !== filters.territoryId) return false;
      if (filters.visibility && issue.visibility !== filters.visibility) return false;
      return true;
    });

    const page = filters.page ?? 0;
    const size = filters.size ?? 10;
    const start = page * size;
    const content = filtered.slice(start, start + size);
    const totalPages = Math.max(1, Math.ceil(filtered.length / size));

    return {
      content,
      totalElements: filtered.length,
      totalPages,
      number: page,
      size,
      first: page === 0,
      last: page >= totalPages - 1,
    };
  }

  const params = new URLSearchParams();
  params.set('page', String(filters.page ?? 0));
  params.set('size', String(filters.size ?? 10));
  params.set('sortBy', 'createdAt');
  params.set('sortDir', 'desc');

  if (filters.keyword && filters.keyword.trim()) {
    params.set('keyword', filters.keyword.trim());
  }
  if (filters.statusId) {
    params.set('statusId', filters.statusId);
  }
  if (filters.categoryId) {
    params.set('categoryId', filters.categoryId);
  }
  if (filters.territoryId) {
    params.set('territoryId', filters.territoryId);
  }
  if (filters.visibility) {
    params.set('visibility', filters.visibility);
  }

  return apiClient(`/api/issues?${params.toString()}`) as Promise<PageResponse<IssueItem>>;
};

export const fetchComplaintModeration = async (
  issueId: number
): Promise<ModerationInfo | null> => {
  if (shouldUseDevMock()) {
    return MOCK_MODERATION[issueId] ?? null;
  }

  try {
    return (await apiClient(`/api/issues/${issueId}/moderation`)) as ModerationInfo;
  } catch {
    return null;
  }
};

export const fetchComplaintImages = async (
  issueId: number
): Promise<IssueImageInfo[]> => {
  if (shouldUseDevMock()) {
    return [];
  }

  try {
    return (await apiClient(`/api/issues/${issueId}/images`)) as IssueImageInfo[];
  } catch {
    return [];
  }
};
