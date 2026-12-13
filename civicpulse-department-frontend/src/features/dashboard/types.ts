export type Severity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type Visibility = 'PUBLIC' | 'PRIVATE';

export type ModerationStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'FLAGGED';

export type NotificationType =
  | 'ISSUE_CREATED'
  | 'STATUS_UPDATED'
  | 'ASSIGNMENT_CREATED'
  | 'ISSUE_RESOLVED'
  | 'COMMENT_ADDED'
  | 'MODERATION_ALERT'
  | 'MESSAGE_RECEIVED';

export interface IssueResponse {
  issueId: number;
  title: string;
  description: string;
  latitude: number | null;
  longitude: number | null;
  locationPoint: string | null;
  visibility: Visibility;
  severity: Severity;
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

export interface StatusResponse {
  statusId: number;
  statusName: string;
  description: string | null;
}

export interface DepartmentResponse {
  departmentId: number;
  departmentName: string;
  description: string | null;
  contactNumber: string | null;
  email: string | null;
  territoryId: number | null;
  territoryName: string | null;
  hasAccount: boolean;
}

export interface TerritoryResponse {
  territoryId: number;
  territoryName: string;
  territoryType: string | null;
  parentTerritoryId: number | null;
  parentTerritoryName: string | null;
  boundaryGeometry?: string | null;
  createdAt?: string | null;
}

export interface CategoryResponse {
  categoryId: number;
  categoryName: string;
  description: string | null;
}

export interface ModerationResponse {
  moderationId: number;
  toxicityScore: number | null;
  spamScore: number | null;
  privacyDetected: boolean | null;
  textModerationStatus: ModerationStatus;
  reviewedBy: number | null;
  reviewedAt: string | null;
  createdAt: string | null;
  issueId: number;
}

export interface AssignmentResponse {
  assignmentId: number;
  issueId: number;
  departmentId: number;
  departmentName: string;
  assignedUserId: number | null;
  assignedUserFullName: string | null;
  assignedUserEmail: string | null;
  assignedAt: string;
  completedAt: string | null;
}

export interface ResolutionImageItem {
  imageId: number;
  imageUrl: string;
  originalFilename: string | null;
  uploadedAt: string;
}

export interface ResolutionResponse {
  resolutionId: number;
  issueId: number;
  resolutionDescription: string;
  resolutionImage: string | null;
  resolutionImages?: ResolutionImageItem[];
  resolvedAt: string;
  resolvedByUserId: number | null;
  resolvedByUserName: string | null;
  resolvedByUserEmail: string | null;
}

export interface CommentResponse {
  commentId: number;
  commentText: string;
  createdAt: string;
  userId: number | null;
  userFullName: string | null;
  userProfileImage: string | null;
  issueId: number;
}

export interface ImageResponse {
  imageId: number;
  imageUrl: string;
  aiSafetyScore: number | null;
  aiRelevanceScore: number | null;
  moderationStatus: ModerationStatus | null;
  isAnonymized: boolean | null;
  originalFilename: string | null;
  uploadedAt: string | null;
  issueId: number;
}

export interface NotificationResponse {
  notificationId: number;
  title: string;
  message: string;
  notificationType: NotificationType;
  isRead: boolean;
  createdAt: string;
  userId: number | null;
  issueId: number | null;
}

export interface UserProfileResponse {
  userId: number;
  fullName: string;
  email: string;
  phoneNumber: string | null;
  profileImage: string | null;
  role: string;
  accountStatus: string;
  registeredTerritoryId: number | null;
  registeredTerritoryName: string | null;
  territoryId: number | null;
  territoryName: string | null;
  homeLatitude: number | null;
  homeLongitude: number | null;
  createdAt: string;
  reportedIssuesCount: number;
  upvotesGivenCount: number;
}

export interface UpdateIssuePayload {
  title?: string;
  description?: string;
  latitude?: number | null;
  longitude?: number | null;
  locationPoint?: string | null;
  visibility?: Visibility;
  severity?: Severity;
  isTransitReport?: boolean;
  categoryId?: number;
  territoryId?: number | null;
  departmentId?: number | null;
  statusId?: number;
}

export interface UpdateProfilePayload {
  fullName?: string;
  phoneNumber?: string;
  profileImage?: string;
  territoryId?: number | null;
  registeredTerritoryId?: number | null;
  homeLatitude?: number | null;
  homeLongitude?: number | null;
}

export interface UpdateDepartmentPayload {
  departmentName: string;
  description?: string | null;
  contactNumber?: string | null;
  email?: string | null;
  territoryId?: number | null;
}
