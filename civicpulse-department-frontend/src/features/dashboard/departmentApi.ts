import { env } from '../../config/env';
import { ensureValidAccessToken } from '../auth/authService';
import { ApiError, apiClient } from '../../services/apiClient';
import type {
  AssignmentResponse,
  CategoryResponse,
  CommentResponse,
  DepartmentResponse,
  ImageResponse,
  IssueResponse,
  ModerationResponse,
  ModerationStatus,
  NotificationResponse,
  PageResponse,
  ResolutionResponse,
  StatusResponse,
  TerritoryResponse,
  UpdateDepartmentPayload,
  UpdateIssuePayload,
  UpdateProfilePayload,
  UserProfileResponse,
} from './types';

export interface FetchIssuesParams {
  departmentId?: number;
  statusId?: number;
  categoryId?: number;
  territoryId?: number;
  severity?: string;
  keyword?: string;
  page?: number;
  size?: number;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
}

export const departmentApi = {
  async getCurrentProfile(): Promise<UserProfileResponse> {
    return apiClient('/api/users/me') as Promise<UserProfileResponse>;
  },

  async updateCurrentProfile(payload: UpdateProfilePayload): Promise<UserProfileResponse> {
    return apiClient('/api/users/me', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }) as Promise<UserProfileResponse>;
  },

  async uploadProfileImage(file: File): Promise<UserProfileResponse> {
    const formData = new FormData();
    formData.append('profileImage', file);
    return apiClient('/api/users/me/profile-image', {
      method: 'POST',
      body: formData,
    }) as Promise<UserProfileResponse>;
  },

  async deleteProfileImage(): Promise<UserProfileResponse> {
    return apiClient('/api/users/me/profile-image', {
      method: 'DELETE',
    }) as Promise<UserProfileResponse>;
  },

  async getDepartments(territoryId?: number): Promise<DepartmentResponse[]> {
    const query = territoryId !== undefined ? `?territoryId=${territoryId}` : '';
    return apiClient(`/api/departments${query}`) as Promise<DepartmentResponse[]>;
  },

  async getDepartmentById(departmentId: number): Promise<DepartmentResponse> {
    return apiClient(`/api/departments/${departmentId}`) as Promise<DepartmentResponse>;
  },

  async updateDepartment(
    departmentId: number,
    payload: UpdateDepartmentPayload
  ): Promise<DepartmentResponse> {
    return apiClient(`/api/departments/${departmentId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }) as Promise<DepartmentResponse>;
  },

  async getTerritories(): Promise<TerritoryResponse[]> {
    return apiClient('/api/territories') as Promise<TerritoryResponse[]>;
  },

  async getCategories(): Promise<CategoryResponse[]> {
    return apiClient('/api/categories') as Promise<CategoryResponse[]>;
  },

  async getStatuses(): Promise<StatusResponse[]> {
    return apiClient('/api/statuses') as Promise<StatusResponse[]>;
  },

  async getIssues(params: FetchIssuesParams = {}): Promise<PageResponse<IssueResponse>> {
    const search = new URLSearchParams();
    if (params.departmentId !== undefined) search.set('departmentId', String(params.departmentId));
    if (params.statusId !== undefined) search.set('statusId', String(params.statusId));
    if (params.categoryId !== undefined) search.set('categoryId', String(params.categoryId));
    if (params.territoryId !== undefined) search.set('territoryId', String(params.territoryId));
    if (params.severity) search.set('severity', params.severity);
    if (params.keyword && params.keyword.trim()) search.set('keyword', params.keyword.trim());
    search.set('page', String(params.page ?? 0));
    search.set('size', String(params.size ?? 100));
    search.set('sortBy', params.sortBy ?? 'createdAt');
    search.set('sortDir', params.sortDir ?? 'desc');

    return apiClient(`/api/issues?${search.toString()}`) as Promise<PageResponse<IssueResponse>>;
  },

  async getIssueById(issueId: number): Promise<IssueResponse> {
    return apiClient(`/api/issues/${issueId}`) as Promise<IssueResponse>;
  },

  async updateIssue(issueId: number, payload: UpdateIssuePayload): Promise<IssueResponse> {
    return apiClient(`/api/issues/${issueId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }) as Promise<IssueResponse>;
  },

  async getIssueImages(issueId: number): Promise<ImageResponse[]> {
    return apiClient(`/api/issues/${issueId}/images`) as Promise<ImageResponse[]>;
  },

  async getIssueComments(issueId: number): Promise<CommentResponse[]> {
    return apiClient(`/api/issues/${issueId}/comments`) as Promise<CommentResponse[]>;
  },

  async addIssueComment(issueId: number, commentText: string): Promise<CommentResponse> {
    return apiClient(`/api/issues/${issueId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ commentText }),
    }) as Promise<CommentResponse>;
  },

  async getModeration(issueId: number): Promise<ModerationResponse | null> {
    try {
      return (await apiClient(`/api/issues/${issueId}/moderation`)) as ModerationResponse;
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        return null;
      }
      throw err;
    }
  },

  async setModerationStatus(
    issueId: number,
    textModerationStatus: ModerationStatus
  ): Promise<ModerationResponse> {
    return apiClient(`/api/issues/${issueId}/moderation`, {
      method: 'POST',
      body: JSON.stringify({ textModerationStatus }),
    }) as Promise<ModerationResponse>;
  },

  async getAssignments(issueId: number): Promise<AssignmentResponse[]> {
    return apiClient(`/api/issues/${issueId}/assignments`) as Promise<AssignmentResponse[]>;
  },

  async createAssignment(
    issueId: number,
    departmentId: number,
    assignedUserId?: number | null
  ): Promise<AssignmentResponse> {
    return apiClient(`/api/issues/${issueId}/assignments`, {
      method: 'POST',
      body: JSON.stringify({
        departmentId,
        ...(assignedUserId ? { assignedUserId } : {}),
      }),
    }) as Promise<AssignmentResponse>;
  },

  async getResolution(issueId: number): Promise<ResolutionResponse | null> {
    try {
      return (await apiClient(`/api/issues/${issueId}/resolution`)) as ResolutionResponse;
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        return null;
      }
      throw err;
    }
  },

  async createResolution(
    issueId: number,
    resolutionDescription: string,
    resolutionImage?: string | null
  ): Promise<ResolutionResponse> {
    return apiClient(`/api/issues/${issueId}/resolution`, {
      method: 'POST',
      body: JSON.stringify({
        resolutionDescription,
        ...(resolutionImage ? { resolutionImage } : {}),
      }),
    }) as Promise<ResolutionResponse>;
  },

  async createResolutionWithImages(
    issueId: number,
    resolutionDescription: string,
    files: File[],
    onProgress?: (percent: number) => void
  ): Promise<ResolutionResponse> {
    const token = await ensureValidAccessToken();
    const formData = new FormData();
    formData.append('resolutionDescription', resolutionDescription);
    for (const file of files) {
      formData.append('images', file);
    }

    return new Promise<ResolutionResponse>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${env.backendBaseUrl}/api/issues/${issueId}/resolution/with-images`);
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }

      xhr.upload.onprogress = (event) => {
        if (onProgress && event.lengthComputable && event.total > 0) {
          onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
        }
      };

      xhr.onload = () => {
        const text = xhr.responseText || '';
        let parsed: Record<string, unknown> | null = null;
        try {
          parsed = text ? (JSON.parse(text) as Record<string, unknown>) : null;
        } catch {
          parsed = null;
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve((parsed as unknown) as ResolutionResponse);
          return;
        }
        const msg =
          (parsed && typeof parsed.message === 'string' && parsed.message) ||
          `Upload failed (${xhr.status})`;
        reject(new ApiError(msg, xhr.status));
      };

      xhr.onerror = () => {
        reject(new ApiError('Network error while uploading completion photos.', 0));
      };

      xhr.send(formData);
    });
  },

  async updateResolution(
    resolutionId: number,
    resolutionDescription: string,
    resolutionImage?: string | null
  ): Promise<ResolutionResponse> {
    return apiClient(`/api/resolutions/${resolutionId}`, {
      method: 'PUT',
      body: JSON.stringify({
        resolutionDescription,
        ...(resolutionImage ? { resolutionImage } : {}),
      }),
    }) as Promise<ResolutionResponse>;
  },

  async getNotifications(): Promise<NotificationResponse[]> {
    return apiClient('/api/notifications') as Promise<NotificationResponse[]>;
  },

  async getUnreadNotifications(): Promise<NotificationResponse[]> {
    return apiClient('/api/notifications/unread') as Promise<NotificationResponse[]>;
  },

  async markNotificationRead(id: number): Promise<NotificationResponse> {
    return apiClient(`/api/notifications/${id}/read`, {
      method: 'PUT',
    }) as Promise<NotificationResponse>;
  },

  async markAllNotificationsRead(): Promise<void> {
    await apiClient('/api/notifications/read-all', {
      method: 'PUT',
    });
  },

  async launchChangePassword(): Promise<{ launchUrl: string }> {
    return apiClient('/api/departments/me/change-password-launch', {
      method: 'POST',
    }) as Promise<{ launchUrl: string }>;
  },
};
