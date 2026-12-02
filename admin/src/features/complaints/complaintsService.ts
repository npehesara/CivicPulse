import { ApiError, apiClient } from '../../services/apiClient';
import { getAccessToken, isDevPreviewActive } from '../auth/authService';
import type {
  AssignmentInfo,
  CategoryOption,
  CommentInfo,
  CreateAssignmentPayload,
  CreateResolutionPayload,
  IssueImageInfo,
  IssueItem,
  IssueQueryFilters,
  ModerationInfo,
  ModerationPayload,
  OfficialUserOption,
  PageResponse,
  ResolutionInfo,
  StatusOption,
  TerritoryOption,
  UpdateIssuePayload,
  UpdateResolutionPayload,
} from '../../types/complaints';
import type { DepartmentItem } from '../../types/departments';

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

const MOCK_DEPARTMENTS: DepartmentItem[] = [
  {
    departmentId: 1,
    departmentName: 'Colombo Municipal Engineering',
    description: 'Handles streetlights, sidewalks, and municipal road maintenance.',
    contactNumber: '0112684290',
    email: 'engineering@cmc.gov.lk',
    territoryId: 1,
    territoryName: 'Colombo',
  },
  {
    departmentId: 3,
    departmentName: 'Kandy Solid Waste Unit',
    description: 'Public sanitation, waste collection, and recycling services.',
    contactNumber: '0812223456',
    email: 'waste@kandy.mc.gov.lk',
    territoryId: 4,
    territoryName: 'Kandy',
  },
];

let mockIssues: IssueItem[] = [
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
];

const mockModeration: Record<number, ModerationInfo> = {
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

const mockAssignments: Record<number, AssignmentInfo[]> = {};
const mockResolutions: Record<number, ResolutionInfo> = {};

export const fetchComplaintFilterOptions = async (): Promise<{
  territories: TerritoryOption[];
  categories: CategoryOption[];
  statuses: StatusOption[];
  departments: DepartmentItem[];
}> => {
  if (shouldUseDevMock()) {
    return {
      territories: MOCK_TERRITORIES,
      categories: MOCK_CATEGORIES,
      statuses: MOCK_STATUSES,
      departments: MOCK_DEPARTMENTS,
    };
  }

  const [territories, categories, statuses, departments] = await Promise.all([
    apiClient('/api/territories') as Promise<TerritoryOption[]>,
    apiClient('/api/categories') as Promise<CategoryOption[]>,
    apiClient('/api/statuses') as Promise<StatusOption[]>,
    apiClient('/api/departments') as Promise<DepartmentItem[]>,
  ]);

  return { territories, categories, statuses, departments };
};

export const fetchStatuses = async (): Promise<StatusOption[]> => {
  if (shouldUseDevMock()) {
    return MOCK_STATUSES;
  }
  return (await apiClient('/api/statuses')) as StatusOption[];
};

export const fetchComplaintById = async (issueId: number): Promise<IssueItem> => {
  if (shouldUseDevMock()) {
    const found = mockIssues.find((i) => i.issueId === issueId);
    if (!found) throw new Error('Complaint not found');
    return found;
  }
  return (await apiClient(`/api/issues/${issueId}`)) as IssueItem;
};

export const fetchComplaints = async (
  filters: IssueQueryFilters
): Promise<PageResponse<IssueItem>> => {
  if (shouldUseDevMock()) {
    const keyword = filters.keyword?.trim().toLowerCase() || '';
    const filtered = mockIssues.filter((issue) => {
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
      if (filters.departmentId && String(issue.departmentId ?? '') !== filters.departmentId) return false;
      if (filters.severity && issue.severity !== filters.severity) return false;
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

  if (filters.keyword?.trim()) {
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
  if (filters.departmentId) {
    params.set('departmentId', filters.departmentId);
  }
  if (filters.severity) {
    params.set('severity', filters.severity);
  }
  if (filters.visibility) {
    params.set('visibility', filters.visibility);
  }

  return apiClient(`/api/issues?${params.toString()}`) as Promise<PageResponse<IssueItem>>;
};

export const updateComplaint = async (
  issueId: number,
  payload: UpdateIssuePayload
): Promise<IssueItem> => {
  if (shouldUseDevMock()) {
    const existing = mockIssues.find((i) => i.issueId === issueId);
    if (!existing) throw new Error('Complaint not found');
    const nextStatus = payload.statusId
      ? MOCK_STATUSES.find((s) => s.statusId === payload.statusId)
      : undefined;
    const nextDept = payload.departmentId
      ? MOCK_DEPARTMENTS.find((d) => d.departmentId === payload.departmentId)
      : undefined;
    const updated: IssueItem = {
      ...existing,
      statusId: nextStatus ? nextStatus.statusId : existing.statusId,
      statusName: nextStatus ? nextStatus.statusName : existing.statusName,
      severity: payload.severity ?? existing.severity,
      departmentId: nextDept ? nextDept.departmentId : existing.departmentId,
      departmentName: nextDept ? nextDept.departmentName : existing.departmentName,
      visibility: payload.visibility ?? existing.visibility,
      updatedAt: new Date().toISOString(),
    };
    mockIssues = mockIssues.map((i) => (i.issueId === issueId ? updated : i));
    return updated;
  }

  return (await apiClient(`/api/issues/${issueId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })) as IssueItem;
};

export const deleteComplaint = async (issueId: number): Promise<void> => {
  if (shouldUseDevMock()) {
    mockIssues = mockIssues.filter((i) => i.issueId !== issueId);
    return;
  }

  await apiClient(`/api/issues/${issueId}`, {
    method: 'DELETE',
  });
};

export const fetchComplaintModeration = async (
  issueId: number
): Promise<ModerationInfo | null> => {
  if (shouldUseDevMock()) {
    return mockModeration[issueId] ?? null;
  }

  try {
    return (await apiClient(`/api/issues/${issueId}/moderation`)) as ModerationInfo;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
};

export const updateComplaintModeration = async (
  issueId: number,
  payload: ModerationPayload
): Promise<ModerationInfo> => {
  if (shouldUseDevMock()) {
    const existing = mockModeration[issueId];
    const updated: ModerationInfo = {
      moderationId: existing?.moderationId ?? issueId,
      toxicityScore: payload.toxicityScore ?? existing?.toxicityScore ?? null,
      spamScore: payload.spamScore ?? existing?.spamScore ?? null,
      privacyDetected: payload.privacyDetected ?? existing?.privacyDetected ?? false,
      textModerationStatus: payload.textModerationStatus,
      reviewedBy: 1,
      reviewedAt: new Date().toISOString(),
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      issueId,
    };
    mockModeration[issueId] = updated;
    return updated;
  }

  return (await apiClient(`/api/issues/${issueId}/moderation`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })) as ModerationInfo;
};

export const fetchComplaintImages = async (
  issueId: number
): Promise<IssueImageInfo[]> => {
  if (shouldUseDevMock()) {
    return [];
  }

  try {
    return (await apiClient(`/api/issues/${issueId}/images`)) as IssueImageInfo[];
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return [];
    }
    throw err;
  }
};

export const fetchComplaintAssignments = async (
  issueId: number
): Promise<AssignmentInfo[]> => {
  if (shouldUseDevMock()) {
    return mockAssignments[issueId] ?? [];
  }

  return (await apiClient(`/api/issues/${issueId}/assignments`)) as AssignmentInfo[];
};

export const createComplaintAssignment = async (
  issueId: number,
  payload: CreateAssignmentPayload
): Promise<AssignmentInfo> => {
  if (shouldUseDevMock()) {
    const dept = MOCK_DEPARTMENTS.find((d) => d.departmentId === payload.departmentId);
    const created: AssignmentInfo = {
      assignmentId: Date.now(),
      issueId,
      departmentId: payload.departmentId,
      departmentName: dept?.departmentName ?? 'Department',
      assignedUserId: payload.assignedUserId ?? null,
      assignedUserFullName: payload.assignedUserId ? 'Department Official' : null,
      assignedUserEmail: null,
      assignedAt: new Date().toISOString(),
      completedAt: null,
    };
    mockAssignments[issueId] = [created, ...(mockAssignments[issueId] ?? [])];
    await updateComplaint(issueId, { departmentId: payload.departmentId, statusId: 2 });
    return created;
  }

  return (await apiClient(`/api/issues/${issueId}/assignments`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })) as AssignmentInfo;
};

export const searchOfficialUsers = async (
  query: string
): Promise<OfficialUserOption[]> => {
  if (!query.trim()) return [];
  if (shouldUseDevMock()) {
    return [];
  }

  const results = (await apiClient(
    `/api/users/search?query=${encodeURIComponent(query.trim())}`
  )) as OfficialUserOption[];

  return results.filter((u) => u.role === 'OFFICIAL' || u.role === 'ADMIN');
};

export const fetchComplaintResolution = async (
  issueId: number
): Promise<ResolutionInfo | null> => {
  if (shouldUseDevMock()) {
    return mockResolutions[issueId] ?? null;
  }

  try {
    return (await apiClient(`/api/issues/${issueId}/resolution`)) as ResolutionInfo;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
};

export const createComplaintResolution = async (
  issueId: number,
  payload: CreateResolutionPayload
): Promise<ResolutionInfo> => {
  if (shouldUseDevMock()) {
    const created: ResolutionInfo = {
      resolutionId: Date.now(),
      issueId,
      resolutionDescription: payload.resolutionDescription,
      resolutionImage: payload.resolutionImage ?? null,
      resolvedAt: new Date().toISOString(),
      resolvedByUserId: 1,
      resolvedByUserName: 'Preview Admin',
      resolvedByUserEmail: null,
    };
    mockResolutions[issueId] = created;
    await updateComplaint(issueId, { statusId: 4 });
    return created;
  }

  return (await apiClient(`/api/issues/${issueId}/resolution`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })) as ResolutionInfo;
};

export const updateComplaintResolution = async (
  resolutionId: number,
  payload: UpdateResolutionPayload
): Promise<ResolutionInfo> => {
  if (shouldUseDevMock()) {
    const existing = Object.values(mockResolutions).find(
      (r) => r.resolutionId === resolutionId
    );
    if (!existing) throw new Error('Resolution not found');
    const updated: ResolutionInfo = {
      ...existing,
      resolutionDescription:
        payload.resolutionDescription ?? existing.resolutionDescription,
      resolutionImage:
        payload.resolutionImage !== undefined
          ? payload.resolutionImage
          : existing.resolutionImage,
    };
    mockResolutions[existing.issueId] = updated;
    return updated;
  }

  return (await apiClient(`/api/resolutions/${resolutionId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })) as ResolutionInfo;
};

export const fetchComplaintComments = async (
  issueId: number
): Promise<CommentInfo[]> => {
  if (shouldUseDevMock()) {
    return [];
  }
  return (await apiClient(`/api/issues/${issueId}/comments`)) as CommentInfo[];
};

export const deleteComplaintComment = async (commentId: number): Promise<void> => {
  if (shouldUseDevMock()) {
    return;
  }
  await apiClient(`/api/comments/${commentId}`, {
    method: 'DELETE',
  });
};
