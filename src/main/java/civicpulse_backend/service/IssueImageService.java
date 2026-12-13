package civicpulse_backend.service;

import civicpulse_backend.dto.image.CloudinaryUploadResult;
import civicpulse_backend.dto.image.CreateImageRequest;
import civicpulse_backend.dto.image.ImageResponse;
import civicpulse_backend.entity.Issue;
import civicpulse_backend.entity.IssueImage;
import civicpulse_backend.entity.Role;
import civicpulse_backend.entity.User;
import civicpulse_backend.entity.Visibility;
import civicpulse_backend.exception.ResourceNotFoundException;
import civicpulse_backend.exception.UnauthorizedOperationException;
import civicpulse_backend.repository.IssueImageRepository;
import civicpulse_backend.repository.IssueRepository;
import civicpulse_backend.security.SecurityUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class IssueImageService {

    public static final int MAX_IMAGES_PER_ISSUE = 5;
    private static final Logger log = LoggerFactory.getLogger(IssueImageService.class);

    private final IssueImageRepository imageRepository;
    private final IssueRepository issueRepository;
    private final SecurityUtils securityUtils;
    private final CloudinaryService cloudinaryService;

    public IssueImageService(IssueImageRepository imageRepository,
                             IssueRepository issueRepository,
                             SecurityUtils securityUtils,
                             CloudinaryService cloudinaryService) {
        this.imageRepository = imageRepository;
        this.issueRepository = issueRepository;
        this.securityUtils = securityUtils;
        this.cloudinaryService = cloudinaryService;
    }

    @Transactional
    public ImageResponse addImageToIssue(Long issueId, CreateImageRequest request) {
        Issue issue = issueRepository.findById(issueId)
                .orElseThrow(() -> new ResourceNotFoundException("Issue not found with id: " + issueId));

        if (Boolean.TRUE.equals(issue.getIsDeleted())) {
            throw new ResourceNotFoundException("Issue not found with id: " + issueId);
        }

        User currentUser = securityUtils.getCurrentUser();
        boolean isOwner = issue.getUser().getUserId().equals(currentUser.getUserId());
        boolean isStaff = currentUser.getRole() == Role.ADMIN || currentUser.getRole() == Role.OFFICIAL;

        if (!isOwner && !isStaff) {
            throw new UnauthorizedOperationException("Only the issue reporter or staff can attach images");
        }

        long existingCount = imageRepository.countByIssue_IssueId(issueId);
        if (existingCount >= MAX_IMAGES_PER_ISSUE) {
            throw new IllegalArgumentException("An issue can have at most " + MAX_IMAGES_PER_ISSUE + " evidence images");
        }

        IssueImage image = new IssueImage();
        image.setImageUrl(request.getImageUrl().trim());
        image.setOriginalFilename(request.getOriginalFilename());
        image.setAiSafetyScore(request.getAiSafetyScore());
        image.setAiRelevanceScore(request.getAiRelevanceScore());
        image.setIsAnonymized(request.getIsAnonymized() != null ? request.getIsAnonymized() : false);
        image.setUploadedAt(LocalDateTime.now());
        image.setIssue(issue);

        IssueImage saved = imageRepository.save(image);
        return ImageResponse.fromEntity(saved);
    }

    @Transactional
    public List<ImageResponse> uploadIssueImages(Long issueId, List<MultipartFile> files) {
        if (files == null || files.isEmpty()) {
            return List.of();
        }

        List<MultipartFile> nonEmptyFiles = files.stream()
                .filter(f -> f != null && !f.isEmpty())
                .toList();
        if (nonEmptyFiles.isEmpty()) {
            throw new IllegalArgumentException("At least one non-empty image file is required");
        }

        Issue issue = issueRepository.findById(issueId)
                .orElseThrow(() -> new ResourceNotFoundException("Issue not found with id: " + issueId));

        if (Boolean.TRUE.equals(issue.getIsDeleted())) {
            throw new ResourceNotFoundException("Issue not found with id: " + issueId);
        }

        User currentUser = securityUtils.getCurrentUser();
        boolean isOwner = issue.getUser().getUserId().equals(currentUser.getUserId());
        boolean isStaff = currentUser.getRole() == Role.ADMIN || currentUser.getRole() == Role.OFFICIAL;

        if (!isOwner && !isStaff) {
            throw new UnauthorizedOperationException("Only the issue reporter or staff can attach images");
        }

        long existingCount = imageRepository.countByIssue_IssueId(issueId);
        if (existingCount + nonEmptyFiles.size() > MAX_IMAGES_PER_ISSUE) {
            throw new IllegalArgumentException(
                    "An issue can have at most " + MAX_IMAGES_PER_ISSUE + " evidence images");
        }

        List<CloudinaryUploadResult> uploaded = new ArrayList<>();
        List<ImageResponse> responses = new ArrayList<>();

        try {
            for (MultipartFile file : nonEmptyFiles) {
                CloudinaryUploadResult result = cloudinaryService.uploadIssueImage(file);
                uploaded.add(result);

                IssueImage image = new IssueImage();
                image.setImageUrl(result.secureUrl());
                image.setOriginalFilename(file.getOriginalFilename());
                image.setUploadedAt(LocalDateTime.now());
                image.setIssue(issue);

                IssueImage saved = imageRepository.save(image);
                responses.add(ImageResponse.fromEntity(saved));
            }
            return responses;
        } catch (Exception ex) {
            for (CloudinaryUploadResult result : uploaded) {
                try {
                    cloudinaryService.deleteImage(result.publicId());
                } catch (Exception cleanupEx) {
                    log.warn("Failed to clean up Cloudinary image [{}]: {}",
                            result.publicId(), cleanupEx.getMessage());
                }
            }
            throw ex;
        }
    }

    @Transactional(readOnly = true)
    public List<ImageResponse> getImagesForIssue(Long issueId) {
        Issue issue = issueRepository.findById(issueId)
                .orElseThrow(() -> new ResourceNotFoundException("Issue not found with id: " + issueId));

        if (Boolean.TRUE.equals(issue.getIsDeleted())) {
            throw new ResourceNotFoundException("Issue not found with id: " + issueId);
        }

        if (issue.getVisibility() == Visibility.PRIVATE) {
            User currentUser = null;
            try {
                currentUser = securityUtils.getCurrentUser();
            } catch (Exception ignored) {
            }
            boolean isStaff = currentUser != null
                    && (currentUser.getRole() == Role.ADMIN || currentUser.getRole() == Role.OFFICIAL);
            boolean isOwner = currentUser != null
                    && issue.getUser() != null
                    && issue.getUser().getUserId().equals(currentUser.getUserId());
            if (!isOwner && !isStaff) {
                throw new UnauthorizedOperationException("You do not have permission to view images for this private issue");
            }
        }

        return imageRepository.findByIssue_IssueIdOrderByUploadedAtAscImageIdAsc(issueId).stream()
                .map(ImageResponse::fromEntity)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public Map<Long, List<ImageResponse>> getImagesForIssueIds(Collection<Long> issueIds) {
        if (issueIds == null || issueIds.isEmpty()) {
            return Collections.emptyMap();
        }
        return imageRepository.findByIssue_IssueIdInOrderByUploadedAtAscImageIdAsc(issueIds).stream()
                .map(ImageResponse::fromEntity)
                .filter(img -> img != null && img.getIssueId() != null)
                .collect(Collectors.groupingBy(
                        ImageResponse::getIssueId,
                        LinkedHashMap::new,
                        Collectors.toList()));
    }

    @Transactional
    public void deleteImage(Long issueId, Long imageId) {
        IssueImage image = imageRepository.findById(imageId)
                .orElseThrow(() -> new ResourceNotFoundException("Image not found with id: " + imageId));

        if (!image.getIssue().getIssueId().equals(issueId)) {
            throw new IllegalArgumentException("Image does not belong to issue with id: " + issueId);
        }

        User currentUser = securityUtils.getCurrentUser();
        boolean isOwner = image.getIssue().getUser().getUserId().equals(currentUser.getUserId());
        boolean isStaff = currentUser.getRole() == Role.ADMIN || currentUser.getRole() == Role.OFFICIAL;

        if (!isOwner && !isStaff) {
            throw new UnauthorizedOperationException("You do not have permission to delete this image");
        }

        imageRepository.delete(image);
    }
}
