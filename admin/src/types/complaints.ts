export type ComplaintVisibility = 'PUBLIC' | 'PRIVATE';

export type ComplaintSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type ModerationStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'FLAGGED';

export interface IssueItem {
  issueId: number;
  title: string;
  description: string;
  latitude: number | null;
  longitude: number | null;
  locationPoint: string | null;
  visibility: ComplaintVisibility;
  severity: ComplaintSeverity;
  isTransitReport: boolean;
  createdAt: string;
  updatedAt: string | null;
  userId: number | null;
  userFullName: string | null;
  userEmail: string | null;
  categoryId: number | null;
  categoryName: string | null;
  territoryId: number | null;
  territoryName: string | null;
  departmentId: number | null;
  departmentName: string | null;
  statusId: number | null;
  statusName: string | null;
  upvoteCount: number;
  commentCount: number;
}

export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
  first: boolean;
  last: boolean;
}

export interface CategoryOption {
  categoryId: number;
  categoryName: string;
  description: string | null;
}

export interface StatusOption {
  statusId: number;
  statusName: string;
  description: string | null;
}

export interface TerritoryOption {
  territoryId: number;
  territoryName: string;
  territoryType: string | null;
  parentTerritoryId: number | null;
  parentTerritoryName: string | null;
}

export interface ModerationInfo {
  moderationId: number;
  toxicityScore: number | null;
  spamScore: number | null;
  privacyDetected: boolean;
  textModerationStatus: ModerationStatus;
  reviewedBy: number | null;
  reviewedAt: string | null;
  createdAt: string | null;
  issueId: number;
}

export interface IssueImageInfo {
  imageId: number;
  imageUrl: string;
  aiSafetyScore: number | null;
  aiRelevanceScore: number | null;
  moderationStatus: ModerationStatus;
  isAnonymized: boolean;
  originalFilename: string | null;
  uploadedAt: string | null;
  issueId: number;
}

export interface IssueQueryFilters {
  keyword?: string;
  statusId?: string;
  categoryId?: string;
  territoryId?: string;
  visibility?: '' | ComplaintVisibility;
  page?: number;
  size?: number;
}
