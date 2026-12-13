package civicpulse_backend.service;

import civicpulse_backend.dto.image.CloudinaryUploadResult;
import civicpulse_backend.dto.resolution.CreateResolutionRequest;
import civicpulse_backend.dto.resolution.ResolutionResponse;
import civicpulse_backend.dto.resolution.UpdateResolutionRequest;
import civicpulse_backend.entity.*;
import civicpulse_backend.exception.ConflictException;
import civicpulse_backend.exception.ResourceNotFoundException;
import civicpulse_backend.exception.UnauthorizedOperationException;
import civicpulse_backend.repository.DepartmentRepository;
import civicpulse_backend.repository.IssueRepository;
import civicpulse_backend.repository.ResolutionRepository;
import civicpulse_backend.security.SecurityUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Service
public class ResolutionService {

    private static final Logger log = LoggerFactory.getLogger(ResolutionService.class);
    public static final int MAX_RESOLUTION_IMAGES = 5;

    private final ResolutionRepository resolutionRepository;
    private final IssueRepository issueRepository;
    private final DepartmentRepository departmentRepository;
    private final CloudinaryService cloudinaryService;
    private final IssueStatusService statusService;
    private final NotificationService notificationService;
    private final SecurityUtils securityUtils;

    public ResolutionService(ResolutionRepository resolutionRepository,
                             IssueRepository issueRepository,
                             DepartmentRepository departmentRepository,
                             CloudinaryService cloudinaryService,
                             IssueStatusService statusService,
                             NotificationService notificationService,
                             SecurityUtils securityUtils) {
        this.resolutionRepository = resolutionRepository;
        this.issueRepository = issueRepository;
        this.departmentRepository = departmentRepository;
        this.cloudinaryService = cloudinaryService;
        this.statusService = statusService;
        this.notificationService = notificationService;
        this.securityUtils = securityUtils;
    }

    @Transactional
    public ResolutionResponse createResolution(Long issueId, CreateResolutionRequest request) {
        Issue issue = issueRepository.findById(issueId)
                .orElseThrow(() -> new ResourceNotFoundException("Issue not found with id: " + issueId));

        User currentUser = securityUtils.getCurrentUser();
        verifyResolutionPermission(issue, currentUser);

        if (resolutionRepository.existsByIssue_IssueId(issueId)) {
            throw new ConflictException("A resolution already exists for issue id: " + issueId);
        }

        Resolution resolution = new Resolution();
        resolution.setResolutionDescription(request.getResolutionDescription().trim());
        resolution.setResolutionImage(request.getResolutionImage());
        resolution.setIssue(issue);
        resolution.setResolvedBy(currentUser);
        resolution.setResolvedAt(LocalDateTime.now());

        Resolution saved = resolutionRepository.save(resolution);

        // Update issue status to RESOLVED
        IssueStatus resolvedStatus = statusService.getOrCreateStatus("RESOLVED", "Issue has been resolved");
        issue.setStatus(resolvedStatus);
        issue.setUpdatedAt(LocalDateTime.now());
        issueRepository.save(issue);

        // Send notification to issue owner
        notificationService.createNotification(
                issue.getUser(),
                issue,
                "Issue Resolved",
                "Your issue '" + issue.getTitle() + "' has been marked as resolved.",
                NotificationType.ISSUE_RESOLVED
        );

        return ResolutionResponse.fromEntity(saved);
    }

    @Transactional
    public ResolutionResponse createResolutionWithImages(
            Long issueId,
            String resolutionDescription,
            List<MultipartFile> images) {
        if (resolutionDescription == null || resolutionDescription.isBlank()) {
            throw new IllegalArgumentException("Resolution description is required");
        }

        List<MultipartFile> nonEmptyImages = new ArrayList<>();
        if (images != null) {
            for (MultipartFile file : images) {
                if (file != null && !file.isEmpty()) {
                    nonEmptyImages.add(file);
                }
            }
        }
        if (nonEmptyImages.size() > MAX_RESOLUTION_IMAGES) {
            throw new IllegalArgumentException(
                    "Maximum " + MAX_RESOLUTION_IMAGES + " completion images are allowed per resolution");
        }

        Issue issue = issueRepository.findById(issueId)
                .orElseThrow(() -> new ResourceNotFoundException("Issue not found with id: " + issueId));

        User currentUser = securityUtils.getCurrentUser();
        verifyResolutionPermission(issue, currentUser);

        if (resolutionRepository.existsByIssue_IssueId(issueId)) {
            throw new ConflictException("A resolution already exists for issue id: " + issueId);
        }

        List<CloudinaryUploadResult> uploadedResults = new ArrayList<>();
        try {
            for (MultipartFile file : nonEmptyImages) {
                uploadedResults.add(cloudinaryService.uploadResolutionImage(file));
            }

            Resolution resolution = new Resolution();
            resolution.setResolutionDescription(resolutionDescription.trim());
            resolution.setIssue(issue);
            resolution.setResolvedBy(currentUser);
            resolution.setResolvedAt(LocalDateTime.now());

            for (int i = 0; i < uploadedResults.size(); i++) {
                CloudinaryUploadResult upload = uploadedResults.get(i);
                MultipartFile sourceFile = nonEmptyImages.get(i);
                if (i == 0) {
                    resolution.setResolutionImage(upload.secureUrl());
                }
                ResolutionImage resImage = new ResolutionImage(
                        upload.secureUrl(),
                        upload.publicId(),
                        sourceFile.getOriginalFilename(),
                        upload.bytes(),
                        resolution
                );
                resolution.getResolutionImages().add(resImage);
            }

            Resolution saved = resolutionRepository.save(resolution);

            IssueStatus resolvedStatus = statusService.getOrCreateStatus("RESOLVED", "Issue has been resolved");
            issue.setStatus(resolvedStatus);
            issue.setUpdatedAt(LocalDateTime.now());
            issueRepository.save(issue);

            notificationService.createNotification(
                    issue.getUser(),
                    issue,
                    "Issue Resolved",
                    "Your issue '" + issue.getTitle() + "' has been marked as resolved.",
                    NotificationType.ISSUE_RESOLVED
            );

            return ResolutionResponse.fromEntity(saved);
        } catch (RuntimeException ex) {
            cleanupUploadedImages(uploadedResults);
            throw ex;
        }
    }

    @Transactional(readOnly = true)
    public ResolutionResponse getResolutionForIssue(Long issueId) {
        Issue issue = issueRepository.findById(issueId)
                .orElseThrow(() -> new ResourceNotFoundException("Issue not found with id: " + issueId));

        User currentUser = null;
        try {
            currentUser = securityUtils.getCurrentUser();
        } catch (Exception ignored) {
            // Unauthenticated viewer
        }
        if (issue.getVisibility() == Visibility.PRIVATE) {
            boolean isOwner = currentUser != null && issue.getUser() != null
                    && issue.getUser().getUserId().equals(currentUser.getUserId());
            boolean isAdmin = currentUser != null && currentUser.getRole() == Role.ADMIN;
            boolean isAssignedOfficial = isAssignedDepartmentOfficial(issue, currentUser);
            if (!isOwner && !isAdmin && !isAssignedOfficial) {
                throw new UnauthorizedOperationException("You do not have permission to view this private issue's resolution");
            }
        }

        Resolution resolution = resolutionRepository.findByIssue_IssueId(issueId)
                .orElseThrow(() -> new ResourceNotFoundException("Resolution not found for issue id: " + issueId));

        ResolutionResponse response = ResolutionResponse.fromEntity(resolution);
        boolean isPrivilegedViewer = currentUser != null
                && (currentUser.getRole() == Role.ADMIN || isAssignedDepartmentOfficial(issue, currentUser));
        boolean isResolved = issue.getStatus() != null
                && "RESOLVED".equalsIgnoreCase(issue.getStatus().getStatusName());

        if (!isPrivilegedViewer && !isResolved) {
            response.setResolutionImage(null);
            response.setResolutionImages(List.of());
        }

        return response;
    }

    @Transactional
    public ResolutionResponse updateResolution(Long resolutionId, UpdateResolutionRequest request) {
        Resolution resolution = resolutionRepository.findById(resolutionId)
                .orElseThrow(() -> new ResourceNotFoundException("Resolution not found with id: " + resolutionId));

        User currentUser = securityUtils.getCurrentUser();
        verifyResolutionPermission(resolution.getIssue(), currentUser);

        if (request.getResolutionDescription() != null) {
            resolution.setResolutionDescription(request.getResolutionDescription().trim());
        }
        if (request.getResolutionImage() != null) {
            resolution.setResolutionImage(request.getResolutionImage());
        }

        Resolution saved = resolutionRepository.save(resolution);
        return ResolutionResponse.fromEntity(saved);
    }

    private void verifyResolutionPermission(Issue issue, User currentUser) {
        if (currentUser == null || (currentUser.getRole() != Role.ADMIN && currentUser.getRole() != Role.OFFICIAL)) {
            throw new UnauthorizedOperationException("Only assigned department officials and administrators can resolve issues");
        }
        if (currentUser.getRole() == Role.OFFICIAL && !isAssignedDepartmentOfficial(issue, currentUser)) {
            throw new UnauthorizedOperationException("Only the department assigned to this issue can upload resolution evidence");
        }
    }

    private boolean isAssignedDepartmentOfficial(Issue issue, User user) {
        if (user == null || user.getRole() != Role.OFFICIAL || issue == null || issue.getDepartment() == null) {
            return false;
        }
        return departmentRepository.findByOfficialUser_UserId(user.getUserId())
                .map(dept -> dept.getDepartmentId().equals(issue.getDepartment().getDepartmentId()))
                .orElse(false);
    }

    private void cleanupUploadedImages(List<CloudinaryUploadResult> uploadedResults) {
        for (CloudinaryUploadResult uploaded : uploadedResults) {
            if (uploaded != null && uploaded.publicId() != null) {
                try {
                    cloudinaryService.deleteImage(uploaded.publicId());
                } catch (Exception cleanupEx) {
                    log.error("Failed to clean up Cloudinary resolution image [{}]: {}",
                            uploaded.publicId(), cleanupEx.getMessage(), cleanupEx);
                }
            }
        }
    }
}
