import { ApiError, apiClient } from '../../services/apiClient';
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

export const fetchComplaintFilterOptions = async (): Promise<{
  territories: TerritoryOption[];
  categories: CategoryOption[];
  statuses: StatusOption[];
  departments: DepartmentItem[];
}> => {
  const [territories, categories, statuses, departments] = await Promise.all([
    apiClient('/api/territories/admin') as Promise<TerritoryOption[]>,
    apiClient('/api/categories') as Promise<CategoryOption[]>,
    apiClient('/api/statuses') as Promise<StatusOption[]>,
    apiClient('/api/departments') as Promise<DepartmentItem[]>,
  ]);

  return { territories, categories, statuses, departments };
};

export const fetchStatuses = async (): Promise<StatusOption[]> => {
  return (await apiClient('/api/statuses')) as StatusOption[];
};

export const fetchComplaintById = async (issueId: number): Promise<IssueItem> => {
  return (await apiClient(`/api/issues/${issueId}`)) as IssueItem;
};

export const fetchComplaints = async (
  filters: IssueQueryFilters
): Promise<PageResponse<IssueItem>> => {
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
  return (await apiClient(`/api/issues/${issueId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })) as IssueItem;
};

export const deleteComplaint = async (issueId: number): Promise<void> => {
  await apiClient(`/api/issues/${issueId}`, {
    method: 'DELETE',
  });
};

export const fetchComplaintModeration = async (
  issueId: number
): Promise<ModerationInfo | null> => {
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
  return (await apiClient(`/api/issues/${issueId}/moderation`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })) as ModerationInfo;
};

export const fetchComplaintImages = async (
  issueId: number
): Promise<IssueImageInfo[]> => {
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
  return (await apiClient(`/api/issues/${issueId}/assignments`)) as AssignmentInfo[];
};

export const createComplaintAssignment = async (
  issueId: number,
  payload: CreateAssignmentPayload
): Promise<AssignmentInfo> => {
  return (await apiClient(`/api/issues/${issueId}/assignments`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })) as AssignmentInfo;
};

export const searchOfficialUsers = async (
  query: string
): Promise<OfficialUserOption[]> => {
  if (!query.trim()) return [];

  const results = (await apiClient(
    `/api/users/search?query=${encodeURIComponent(query.trim())}`
  )) as OfficialUserOption[];

  return results.filter((u) => u.role === 'OFFICIAL' || u.role === 'ADMIN');
};

export const fetchComplaintResolution = async (
  issueId: number
): Promise<ResolutionInfo | null> => {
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
  return (await apiClient(`/api/issues/${issueId}/resolution`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })) as ResolutionInfo;
};

export const updateComplaintResolution = async (
  resolutionId: number,
  payload: UpdateResolutionPayload
): Promise<ResolutionInfo> => {
  return (await apiClient(`/api/resolutions/${resolutionId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })) as ResolutionInfo;
};

export const fetchComplaintComments = async (
  issueId: number
): Promise<CommentInfo[]> => {
  return (await apiClient(`/api/issues/${issueId}/comments`)) as CommentInfo[];
};

export const deleteComplaintComment = async (commentId: number): Promise<void> => {
  await apiClient(`/api/comments/${commentId}`, {
    method: 'DELETE',
  });
};
