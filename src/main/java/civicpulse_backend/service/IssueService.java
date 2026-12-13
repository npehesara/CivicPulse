package civicpulse_backend.service;

import civicpulse_backend.dto.image.ImageResponse;
import civicpulse_backend.dto.issue.CreateIssueRequest;
import civicpulse_backend.dto.issue.IssueResponse;
import civicpulse_backend.dto.issue.UpdateIssueRequest;
import civicpulse_backend.entity.*;
import civicpulse_backend.exception.ResourceNotFoundException;
import civicpulse_backend.exception.UnauthorizedOperationException;
import civicpulse_backend.repository.*;
import civicpulse_backend.security.SecurityUtils;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class IssueService {

    private final IssueRepository issueRepository;
    private final IssueCategoryRepository categoryRepository;
    private final TerritoryRepository territoryRepository;
    private final DepartmentRepository departmentRepository;
    private final IssueStatusRepository statusRepository;
    private final IssueStatusService statusService;
    private final ModerationRepository moderationRepository;
    private final UpvoteRepository upvoteRepository;
    private final CommentRepository commentRepository;
    private final NotificationService notificationService;
    private final TerritoryService territoryService;
    private final IssueImageService issueImageService;
    private final SecurityUtils securityUtils;

    public IssueService(IssueRepository issueRepository,
                        IssueCategoryRepository categoryRepository,
                        TerritoryRepository territoryRepository,
                        DepartmentRepository departmentRepository,
                        IssueStatusRepository statusRepository,
                        IssueStatusService statusService,
                        ModerationRepository moderationRepository,
                        UpvoteRepository upvoteRepository,
                        CommentRepository commentRepository,
                        NotificationService notificationService,
                        TerritoryService territoryService,
                        IssueImageService issueImageService,
                        SecurityUtils securityUtils) {
        this.issueRepository = issueRepository;
        this.categoryRepository = categoryRepository;
        this.territoryRepository = territoryRepository;
        this.departmentRepository = departmentRepository;
        this.statusRepository = statusRepository;
        this.statusService = statusService;
        this.moderationRepository = moderationRepository;
        this.upvoteRepository = upvoteRepository;
        this.commentRepository = commentRepository;
        this.notificationService = notificationService;
        this.territoryService = territoryService;
        this.issueImageService = issueImageService;
        this.securityUtils = securityUtils;
    }

    @Transactional
    public IssueResponse createIssue(CreateIssueRequest request) {
        User currentUser = securityUtils.getCurrentUser();

        IssueCategory category = null;
        if (request.getCategoryId() != null) {
            category = categoryRepository.findById(request.getCategoryId())
                    .orElseThrow(() -> new ResourceNotFoundException("Category not found with id: " + request.getCategoryId()));
        }

        Issue issue = new Issue();
        issue.setTitle(request.getTitle().trim());
        issue.setDescription(request.getDescription().trim());
        issue.setLatitude(request.getLatitude());
        issue.setLongitude(request.getLongitude());
        issue.setLocationPoint(request.getLocationPoint() != null && !request.getLocationPoint().isBlank()
                ? request.getLocationPoint().trim()
                : null);
        issue.setVisibility(request.getVisibility() != null ? request.getVisibility() : Visibility.PUBLIC);
        issue.setSeverity(request.getSeverity() != null ? request.getSeverity() : Severity.MEDIUM);
        issue.setIsTransitReport(request.getIsTransitReport() != null ? request.getIsTransitReport() : false);
        issue.setUser(currentUser);
        issue.setCategory(category);
        issue.setCreatedAt(LocalDateTime.now());
        issue.setUpdatedAt(LocalDateTime.now());

        boolean hasLat = request.getLatitude() != null;
        boolean hasLng = request.getLongitude() != null;
        if (hasLat != hasLng) {
            throw new IllegalArgumentException("Both latitude and longitude must be provided together");
        }

        if (hasLat) {
            Territory resolvedTerritory = territoryService.resolveTerritoryForCoordinates(
                    request.getLatitude(), request.getLongitude());
            if (!Boolean.TRUE.equals(resolvedTerritory.getIsActive())) {
                throw new IllegalArgumentException("Selected territory is not active");
            }
            if (request.getTerritoryId() != null
                    && !request.getTerritoryId().equals(resolvedTerritory.getTerritoryId())) {
                throw new IllegalArgumentException("Provided territory does not match the selected coordinates");
            }
            issue.setTerritory(resolvedTerritory);
        } else if (request.getTerritoryId() != null) {
            Territory territory = territoryRepository.findById(request.getTerritoryId())
                    .orElseThrow(() -> new ResourceNotFoundException("Territory not found with id: " + request.getTerritoryId()));
            if (!Boolean.TRUE.equals(territory.getIsActive())) {
                throw new IllegalArgumentException("Selected territory is not active");
            }
            issue.setTerritory(territory);
        }

        Department selectedDepartment = null;
        if (request.getDepartmentId() != null) {
            selectedDepartment = departmentRepository.findById(request.getDepartmentId())
                    .orElseThrow(() -> new ResourceNotFoundException("Department not found with id: " + request.getDepartmentId()));
            if (issue.getTerritory() == null
                    || selectedDepartment.getTerritory() == null
                    || !selectedDepartment.getTerritory().getTerritoryId().equals(issue.getTerritory().getTerritoryId())) {
                throw new IllegalArgumentException("Selected department does not belong to the detected territory");
            }
            issue.setDepartment(selectedDepartment);
        }

        IssueStatus reportedStatus = statusService.getOrCreateStatus("REPORTED", "Issue reported by citizen");
        issue.setStatus(reportedStatus);

        Issue savedIssue = issueRepository.save(issue);

        // Initialize empty moderation record for AI/manual moderation
        Moderation moderation = new Moderation(savedIssue);
        moderationRepository.save(moderation);

        // Send submission notification to citizen
        notificationService.createNotification(
                currentUser,
                savedIssue,
                "Issue Submitted",
                "Your issue '" + savedIssue.getTitle() + "' has been submitted successfully.",
                NotificationType.ISSUE_CREATED
        );

        // Notify selected department official if linked
        if (selectedDepartment != null && selectedDepartment.getOfficialUser() != null) {
            notificationService.createNotification(
                    selectedDepartment.getOfficialUser(),
                    savedIssue,
                    "New Issue Reported",
                    "A new issue '" + savedIssue.getTitle() + "' was reported for " + selectedDepartment.getDepartmentName() + ".",
                    NotificationType.ISSUE_CREATED
            );
        }

        return IssueResponse.fromEntity(savedIssue, 0L, 0L);
    }

    @Transactional
    public IssueResponse createIssueWithImages(CreateIssueRequest request, List<MultipartFile> images) {
        List<MultipartFile> nonEmptyImages = images == null
                ? List.of()
                : images.stream().filter(f -> f != null && !f.isEmpty()).toList();

        if (nonEmptyImages.size() > IssueImageService.MAX_IMAGES_PER_ISSUE) {
            throw new IllegalArgumentException(
                    "An issue can have at most " + IssueImageService.MAX_IMAGES_PER_ISSUE + " evidence images");
        }

        IssueResponse created = createIssue(request);
        if (!nonEmptyImages.isEmpty()) {
            List<ImageResponse> uploaded = issueImageService.uploadIssueImages(created.getIssueId(), nonEmptyImages);
            created.setImages(uploaded);
        }
        return created;
    }

    @Transactional(readOnly = true)
    public Page<IssueResponse> getIssues(Long categoryId,
                                         Long statusId,
                                         Long territoryId,
                                         Severity severity,
                                         Visibility visibility,
                                         Long departmentId,
                                         Long userId,
                                         String keyword,
                                         Pageable pageable) {
        User currentUser = securityUtils.getCurrentUser();
        boolean isStaff = currentUser.getRole() == Role.ADMIN || currentUser.getRole() == Role.OFFICIAL;

        Specification<Issue> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.or(cb.isFalse(root.get("isDeleted")), cb.isNull(root.get("isDeleted"))));

            if (categoryId != null) {
                predicates.add(cb.equal(root.get("category").get("categoryId"), categoryId));
            }
            if (statusId != null) {
                predicates.add(cb.equal(root.get("status").get("statusId"), statusId));
            }
            if (territoryId != null) {
                predicates.add(cb.equal(root.get("territory").get("territoryId"), territoryId));
            }
            if (severity != null) {
                predicates.add(cb.equal(root.get("severity"), severity));
            }
            if (departmentId != null) {
                predicates.add(cb.equal(root.get("department").get("departmentId"), departmentId));
            }

            if (userId != null) {
                predicates.add(cb.equal(root.get("user").get("userId"), userId));
                if (!isStaff && !currentUser.getUserId().equals(userId)) {
                    predicates.add(cb.equal(root.get("visibility"), Visibility.PUBLIC));
                }
            } else if (!isStaff) {
                if (visibility != null) {
                    if (visibility == Visibility.PRIVATE) {
                        predicates.add(cb.and(
                                cb.equal(root.get("visibility"), Visibility.PRIVATE),
                                cb.equal(root.get("user").get("userId"), currentUser.getUserId())
                        ));
                    } else {
                        predicates.add(cb.equal(root.get("visibility"), Visibility.PUBLIC));
                    }
                } else {
                    predicates.add(cb.or(
                            cb.equal(root.get("visibility"), Visibility.PUBLIC),
                            cb.equal(root.get("user").get("userId"), currentUser.getUserId())
                    ));
                }
            } else if (visibility != null) {
                predicates.add(cb.equal(root.get("visibility"), visibility));
            }

            if (keyword != null && !keyword.isBlank()) {
                String searchPattern = "%" + keyword.trim().toLowerCase() + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("title")), searchPattern),
                        cb.like(cb.lower(root.get("description")), searchPattern)
                ));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Page<Issue> issues = issueRepository.findAll(spec, pageable);
        List<IssueResponse> enriched = toIssueResponses(issues.getContent(), currentUser);
        return new org.springframework.data.domain.PageImpl<>(enriched, pageable, issues.getTotalElements());
    }

    @Transactional(readOnly = true)
    public IssueResponse getIssueById(Long id) {
        Issue issue = issueRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Issue not found with id: " + id));

        if (Boolean.TRUE.equals(issue.getIsDeleted())) {
            throw new ResourceNotFoundException("Issue not found with id: " + id);
        }

        User currentUser = null;
        try {
            currentUser = securityUtils.getCurrentUser();
        } catch (Exception ignored) {
        }

        if (issue.getVisibility() == Visibility.PRIVATE) {
            boolean isStaff = currentUser != null && (currentUser.getRole() == Role.ADMIN || currentUser.getRole() == Role.OFFICIAL);
            boolean isOwner = currentUser != null && issue.getUser() != null && issue.getUser().getUserId().equals(currentUser.getUserId());
            if (!isOwner && !isStaff) {
                throw new UnauthorizedOperationException("You do not have permission to view this private issue");
            }
        }

        return toIssueResponses(List.of(issue), currentUser).get(0);
    }

    @Transactional
    public IssueResponse updateIssue(Long id, UpdateIssueRequest request) {
        User currentUser = securityUtils.getCurrentUser();
        Issue issue = issueRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Issue not found with id: " + id));

        boolean isOwner = issue.getUser().getUserId().equals(currentUser.getUserId());
        boolean isStaff = currentUser.getRole() == Role.ADMIN || currentUser.getRole() == Role.OFFICIAL;

        if (!isOwner && !isStaff) {
            throw new UnauthorizedOperationException("You do not have permission to update this issue");
        }

        if (request.getTitle() != null) issue.setTitle(request.getTitle().trim());
        if (request.getDescription() != null) issue.setDescription(request.getDescription().trim());
        if (request.getLatitude() != null) issue.setLatitude(request.getLatitude());
        if (request.getLongitude() != null) issue.setLongitude(request.getLongitude());
        if (request.getLocationPoint() != null) issue.setLocationPoint(request.getLocationPoint());
        if (request.getVisibility() != null) issue.setVisibility(request.getVisibility());
        if (request.getSeverity() != null) issue.setSeverity(request.getSeverity());
        if (request.getIsTransitReport() != null) issue.setIsTransitReport(request.getIsTransitReport());

        if (request.getCategoryId() != null) {
            IssueCategory category = categoryRepository.findById(request.getCategoryId())
                    .orElseThrow(() -> new ResourceNotFoundException("Category not found with id: " + request.getCategoryId()));
            issue.setCategory(category);
        }

        if (request.getTerritoryId() != null) {
            Territory territory = territoryRepository.findById(request.getTerritoryId())
                    .orElseThrow(() -> new ResourceNotFoundException("Territory not found with id: " + request.getTerritoryId()));
            issue.setTerritory(territory);
        }

        if (request.getDepartmentId() != null) {
            Department department = departmentRepository.findById(request.getDepartmentId())
                    .orElseThrow(() -> new ResourceNotFoundException("Department not found with id: " + request.getDepartmentId()));
            issue.setDepartment(department);
        }

        if (request.getStatusId() != null) {
            if (!isStaff) {
                throw new UnauthorizedOperationException("Only officials and administrators can update issue status");
            }
            IssueStatus newStatus = statusRepository.findById(request.getStatusId())
                    .orElseThrow(() -> new ResourceNotFoundException("Status not found with id: " + request.getStatusId()));
            
            if (!issue.getStatus().getStatusId().equals(newStatus.getStatusId())) {
                issue.setStatus(newStatus);
                // Notify issue owner of status change
                notificationService.createNotification(
                        issue.getUser(),
                        issue,
                        "Issue Status Changed",
                        "The status of your issue '" + issue.getTitle() + "' was updated to " + newStatus.getStatusName(),
                        NotificationType.STATUS_UPDATED
                );
            }
        }

        issue.setUpdatedAt(LocalDateTime.now());
        Issue saved = issueRepository.save(issue);

        long upvotes = upvoteRepository.countByIssue_IssueId(saved.getIssueId());
        long comments = commentRepository.findByIssue_IssueIdAndIsDeletedFalseOrderByCreatedAtAsc(saved.getIssueId()).size();
        return IssueResponse.fromEntity(saved, upvotes, comments);
    }

    @Transactional
    public void deleteIssue(Long id) {
        User currentUser = securityUtils.getCurrentUser();
        Issue issue = issueRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Issue not found with id: " + id));

        boolean isOwner = issue.getUser().getUserId().equals(currentUser.getUserId());
        boolean isAdmin = currentUser.getRole() == Role.ADMIN;

        if (!isOwner && !isAdmin) {
            throw new UnauthorizedOperationException("You do not have permission to delete this issue");
        }

        if (!Boolean.TRUE.equals(issue.getIsDeleted())) {
            issue.setIsDeleted(true);
            issue.setDeletedAt(LocalDateTime.now());
            issueRepository.save(issue);
        }
    }

    @Transactional(readOnly = true)
    public Page<IssueResponse> getNearbyIssues(Double latitude, Double longitude, Double radiusKm, Pageable pageable) {
        if (latitude == null || longitude == null) {
            throw new IllegalArgumentException("Latitude and longitude are required for nearby issues query");
        }
        double radius = (radiusKm != null && radiusKm > 0) ? radiusKm : 15.0;

        // Bounding box approximation for database index efficiency (~111 km per degree)
        double latDelta = radius / 111.0;
        double lonDelta = radius / (111.0 * Math.cos(Math.toRadians(latitude)));

        Specification<Issue> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.or(cb.isFalse(root.get("isDeleted")), cb.isNull(root.get("isDeleted"))));
            predicates.add(cb.isNotNull(root.get("latitude")));
            predicates.add(cb.isNotNull(root.get("longitude")));
            predicates.add(cb.equal(root.get("visibility"), Visibility.PUBLIC));
            predicates.add(cb.between(root.get("latitude"), latitude - latDelta, latitude + latDelta));
            predicates.add(cb.between(root.get("longitude"), longitude - lonDelta, longitude + lonDelta));
            return cb.and(predicates.toArray(new Predicate[0]));
        };

        List<Issue> candidates = issueRepository.findAll(spec);

        User currentUser = null;
        try {
            currentUser = securityUtils.getCurrentUser();
        } catch (Exception ignored) {
        }

        // Exact Haversine distance calculation and sorting by proximity
        List<Issue> nearbyIssues = candidates.stream()
                .filter(i -> calculateHaversineDistanceKm(latitude, longitude, i.getLatitude(), i.getLongitude()) <= radius)
                .sorted((a, b) -> Double.compare(
                        calculateHaversineDistanceKm(latitude, longitude, a.getLatitude(), a.getLongitude()),
                        calculateHaversineDistanceKm(latitude, longitude, b.getLatitude(), b.getLongitude())
                ))
                .toList();

        int start = (int) pageable.getOffset();
        int end = Math.min(start + pageable.getPageSize(), nearbyIssues.size());
        List<Issue> pagedEntities = (start <= end && start < nearbyIssues.size()) ? nearbyIssues.subList(start, end) : List.of();
        List<IssueResponse> paged = toIssueResponses(pagedEntities, currentUser);

        return new org.springframework.data.domain.PageImpl<>(paged, pageable, nearbyIssues.size());
    }

    private List<IssueResponse> toIssueResponses(List<Issue> issues, User currentUser) {
        if (issues == null || issues.isEmpty()) {
            return List.of();
        }

        List<Long> issueIds = issues.stream().map(Issue::getIssueId).toList();

        Map<Long, Long> upvoteCounts = new HashMap<>();
        for (Object[] row : upvoteRepository.countUpvotesByIssueIds(issueIds)) {
            upvoteCounts.put((Long) row[0], ((Number) row[1]).longValue());
        }

        Map<Long, Long> commentCounts = new HashMap<>();
        for (Object[] row : commentRepository.countActiveCommentsByIssueIds(issueIds)) {
            commentCounts.put((Long) row[0], ((Number) row[1]).longValue());
        }

        Set<Long> upvotedByMe = new HashSet<>();
        if (currentUser != null) {
            upvotedByMe.addAll(upvoteRepository.findUpvotedIssueIdsByUserAndIssueIds(currentUser.getUserId(), issueIds));
        }

        Map<Long, List<ImageResponse>> imagesByIssue = issueImageService.getImagesForIssueIds(issueIds);

        boolean isStaff = currentUser != null
                && (currentUser.getRole() == Role.ADMIN || currentUser.getRole() == Role.OFFICIAL);

        return issues.stream().map(issue -> {
            Long id = issue.getIssueId();
            boolean isOwner = currentUser != null
                    && issue.getUser() != null
                    && issue.getUser().getUserId().equals(currentUser.getUserId());
            return IssueResponse.fromEntity(
                    issue,
                    upvoteCounts.getOrDefault(id, 0L),
                    commentCounts.getOrDefault(id, 0L),
                    upvotedByMe.contains(id),
                    imagesByIssue.getOrDefault(id, List.of()),
                    isStaff || isOwner
            );
        }).toList();
    }

    private double calculateHaversineDistanceKm(double lat1, double lon1, double lat2, double lon2) {
        final int R = 6371; // Earth radius in km
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }
}
