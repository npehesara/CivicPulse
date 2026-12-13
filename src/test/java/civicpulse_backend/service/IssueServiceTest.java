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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class IssueServiceTest {

    @Mock
    private IssueRepository issueRepository;
    @Mock
    private IssueCategoryRepository categoryRepository;
    @Mock
    private TerritoryRepository territoryRepository;
    @Mock
    private DepartmentRepository departmentRepository;
    @Mock
    private IssueStatusRepository statusRepository;
    @Mock
    private IssueStatusService statusService;
    @Mock
    private ModerationRepository moderationRepository;
    @Mock
    private UpvoteRepository upvoteRepository;
    @Mock
    private CommentRepository commentRepository;
    @Mock
    private NotificationService notificationService;
    @Mock
    private TerritoryService territoryService;
    @Mock
    private IssueImageService issueImageService;
    @Mock
    private SecurityUtils securityUtils;

    @InjectMocks
    private IssueService issueService;

    private User user;
    private User otherUser;
    private IssueCategory category;
    private IssueStatus reportedStatus;
    private Issue issue;

    @BeforeEach
    void setUp() {
        user = new User("John Citizen", "john@example.com", "hash", "0771234567", Role.CITIZEN, AccountStatus.ACTIVE);
        user.setUserId(1L);

        otherUser = new User("Jane Citizen", "jane@example.com", "hash", "0777654321", Role.CITIZEN, AccountStatus.ACTIVE);
        otherUser.setUserId(2L);

        category = new IssueCategory("Roads", "Road issues");
        category.setCategoryId(1L);

        reportedStatus = new IssueStatus("REPORTED", "Reported by citizen");
        reportedStatus.setStatusId(1L);

        issue = new Issue();
        issue.setIssueId(1L);
        issue.setTitle("Pothole on Main St");
        issue.setDescription("Deep pothole near crossing");
        issue.setUser(user);
        issue.setCategory(category);
        issue.setStatus(reportedStatus);
        issue.setCreatedAt(LocalDateTime.now());
        issue.setUpdatedAt(LocalDateTime.now());
    }

    @Test
    void shouldCreateIssueSuccessfully() {
        CreateIssueRequest request = new CreateIssueRequest();
        request.setTitle("Pothole on Main St");
        request.setDescription("Deep pothole near crossing");
        request.setCategoryId(1L);

        when(securityUtils.getCurrentUser()).thenReturn(user);
        when(categoryRepository.findById(1L)).thenReturn(Optional.of(category));
        when(statusService.getOrCreateStatus(eq("REPORTED"), anyString())).thenReturn(reportedStatus);
        when(issueRepository.save(any(Issue.class))).thenReturn(issue);

        IssueResponse response = issueService.createIssue(request);

        assertNotNull(response);
        assertEquals("Pothole on Main St", response.getTitle());
        assertEquals("REPORTED", response.getStatusName());
        verify(moderationRepository).save(any(Moderation.class));
        verify(notificationService).createNotification(eq(user), any(Issue.class), anyString(), anyString(), eq(NotificationType.ISSUE_CREATED));
    }

    @Test
    void shouldThrowExceptionWhenCategoryNotFoundOnCreate() {
        CreateIssueRequest request = new CreateIssueRequest();
        request.setTitle("Pothole on Main St");
        request.setDescription("Deep pothole near crossing");
        request.setCategoryId(999L);

        when(securityUtils.getCurrentUser()).thenReturn(user);
        when(categoryRepository.findById(999L)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () -> issueService.createIssue(request));
    }

    @Test
    void shouldGetIssueById() {
        when(issueRepository.findById(1L)).thenReturn(Optional.of(issue));
        when(securityUtils.getCurrentUser()).thenReturn(otherUser);
        when(upvoteRepository.countUpvotesByIssueIds(List.of(1L))).thenReturn(List.<Object[]>of(new Object[]{1L, 5L}));
        when(commentRepository.countActiveCommentsByIssueIds(List.of(1L))).thenReturn(Collections.emptyList());
        when(upvoteRepository.findUpvotedIssueIdsByUserAndIssueIds(otherUser.getUserId(), List.of(1L))).thenReturn(List.of(1L));
        when(issueImageService.getImagesForIssueIds(List.of(1L))).thenReturn(Collections.emptyMap());

        IssueResponse response = issueService.getIssueById(1L);
        assertNotNull(response);
        assertEquals(1L, response.getIssueId());
        assertEquals(5L, response.getUpvoteCount());
        assertTrue(response.getHasUpvoted());
        assertNull(response.getUserEmail());
    }

    @Test
    void shouldGetIssuesPaginated() {
        Page<Issue> page = new PageImpl<>(List.of(issue));
        when(issueRepository.findAll(any(Specification.class), any(PageRequest.class))).thenReturn(page);
        when(upvoteRepository.countUpvotesByIssueIds(List.of(1L))).thenReturn(List.<Object[]>of(new Object[]{1L, 2L}));
        when(commentRepository.countActiveCommentsByIssueIds(List.of(1L))).thenReturn(Collections.emptyList());
        when(upvoteRepository.findUpvotedIssueIdsByUserAndIssueIds(user.getUserId(), List.of(1L))).thenReturn(Collections.emptyList());
        when(issueImageService.getImagesForIssueIds(List.of(1L))).thenReturn(Collections.emptyMap());

        when(securityUtils.getCurrentUser()).thenReturn(user);
        Page<IssueResponse> result = issueService.getIssues(null, null, null, null, null, null, null, null, PageRequest.of(0, 10));
        assertNotNull(result);
        assertEquals(1, result.getTotalElements());
        assertEquals(2L, result.getContent().get(0).getUpvoteCount());
        assertEquals(user.getEmail(), result.getContent().get(0).getUserEmail());
    }

    @Test
    void shouldUpdateIssueByOwner() {
        UpdateIssueRequest request = new UpdateIssueRequest();
        request.setTitle("Updated Title");

        when(securityUtils.getCurrentUser()).thenReturn(user);
        when(issueRepository.findById(1L)).thenReturn(Optional.of(issue));
        when(issueRepository.save(any(Issue.class))).thenReturn(issue);

        IssueResponse response = issueService.updateIssue(1L, request);
        assertNotNull(response);
        verify(issueRepository).save(issue);
    }

    @Test
    void shouldThrowExceptionWhenUnauthorizedUserUpdatesIssue() {
        UpdateIssueRequest request = new UpdateIssueRequest();
        request.setTitle("Hacked Title");

        when(securityUtils.getCurrentUser()).thenReturn(otherUser);
        when(issueRepository.findById(1L)).thenReturn(Optional.of(issue));

        assertThrows(UnauthorizedOperationException.class, () -> issueService.updateIssue(1L, request));
    }

    @Test
    void shouldSoftDeleteIssueByOwnerAndHideFromSubsequentReads() {
        when(securityUtils.getCurrentUser()).thenReturn(user);
        when(issueRepository.findById(1L)).thenReturn(Optional.of(issue));

        issueService.deleteIssue(1L);

        assertTrue(issue.getIsDeleted());
        assertNotNull(issue.getDeletedAt());
        verify(issueRepository).save(issue);
        verify(issueRepository, never()).delete(any(Issue.class));

        assertThrows(ResourceNotFoundException.class, () -> issueService.getIssueById(1L));
    }

    @Test
    void shouldThrowExceptionWhenUnauthorizedCitizenDeletesIssue() {
        when(securityUtils.getCurrentUser()).thenReturn(otherUser);
        when(issueRepository.findById(1L)).thenReturn(Optional.of(issue));

        assertThrows(UnauthorizedOperationException.class, () -> issueService.deleteIssue(1L));
        assertFalse(issue.getIsDeleted());
        verify(issueRepository, never()).save(any());
    }

    @Test
    void shouldGetNearbyIssuesWithinRadius() {
        Issue nearIssue = new Issue();
        nearIssue.setIssueId(2L);
        nearIssue.setTitle("Near Issue");
        nearIssue.setDescription("Nearby pothole");
        nearIssue.setLatitude(6.9275);
        nearIssue.setLongitude(79.8615);
        nearIssue.setUser(user);
        nearIssue.setCategory(category);
        nearIssue.setStatus(reportedStatus);
        nearIssue.setVisibility(Visibility.PUBLIC);

        Issue farIssue = new Issue();
        farIssue.setIssueId(3L);
        farIssue.setTitle("Far Issue");
        farIssue.setDescription("Far away issue");
        farIssue.setLatitude(7.2906); // Kandy (~95 km away)
        farIssue.setLongitude(80.6337);
        farIssue.setUser(user);
        farIssue.setCategory(category);
        farIssue.setStatus(reportedStatus);
        farIssue.setVisibility(Visibility.PUBLIC);

        when(issueRepository.findAll(any(Specification.class))).thenReturn(List.of(nearIssue, farIssue));
        when(upvoteRepository.countUpvotesByIssueIds(List.of(2L))).thenReturn(Collections.emptyList());
        when(commentRepository.countActiveCommentsByIssueIds(List.of(2L))).thenReturn(Collections.emptyList());
        when(issueImageService.getImagesForIssueIds(List.of(2L))).thenReturn(Collections.emptyMap());

        Page<IssueResponse> nearby = issueService.getNearbyIssues(6.9271, 79.8612, 10.0, PageRequest.of(0, 10));

        assertNotNull(nearby);
        assertEquals(1, nearby.getTotalElements());
        assertEquals(2L, nearby.getContent().get(0).getIssueId());
    }

    @Test
    void shouldCreateIssueWithCoordinatesAndValidDepartmentAndNotifyOfficial() {
        Territory colombo = new Territory("Colombo", "DISTRICT", null, "{}");
        colombo.setTerritoryId(1L);
        colombo.setIsActive(true);

        User official = new User("Works Official", "works@civicpulse.gov", "hash", null, Role.OFFICIAL, AccountStatus.ACTIVE);
        official.setUserId(50L);

        Department dept = new Department("Public Works", "Roads", "011", "works@civicpulse.gov", colombo);
        dept.setDepartmentId(10L);
        dept.setOfficialUser(official);

        CreateIssueRequest request = new CreateIssueRequest();
        request.setTitle("Broken streetlight");
        request.setDescription("Streetlight out at junction");
        request.setCategoryId(1L);
        request.setLatitude(6.9271);
        request.setLongitude(79.8612);
        request.setLocationPoint("Colombo Fort");
        request.setDepartmentId(10L);

        when(securityUtils.getCurrentUser()).thenReturn(user);
        when(categoryRepository.findById(1L)).thenReturn(Optional.of(category));
        when(territoryService.resolveTerritoryForCoordinates(6.9271, 79.8612)).thenReturn(colombo);
        when(departmentRepository.findById(10L)).thenReturn(Optional.of(dept));
        when(statusService.getOrCreateStatus(eq("REPORTED"), anyString())).thenReturn(reportedStatus);
        when(issueRepository.save(any(Issue.class))).thenAnswer(inv -> {
            Issue saved = inv.getArgument(0);
            saved.setIssueId(77L);
            return saved;
        });

        IssueResponse response = issueService.createIssue(request);

        assertEquals(1L, response.getTerritoryId());
        assertEquals(10L, response.getDepartmentId());
        assertEquals(Severity.MEDIUM, response.getSeverity());
        verify(notificationService).createNotification(eq(official), any(Issue.class), anyString(), anyString(), eq(NotificationType.ISSUE_CREATED));
    }

    @Test
    void shouldRejectDepartmentFromDifferentTerritory() {
        Territory colombo = new Territory("Colombo", "DISTRICT", null, "{}");
        colombo.setTerritoryId(1L);
        colombo.setIsActive(true);
        Territory kandy = new Territory("Kandy", "DISTRICT", null, "{}");
        kandy.setTerritoryId(4L);

        Department kandyDept = new Department("Kandy Water", "Water", "081", "water@kandy.gov", kandy);
        kandyDept.setDepartmentId(20L);

        CreateIssueRequest request = new CreateIssueRequest();
        request.setTitle("Water leak");
        request.setDescription("Main pipe leak");
        request.setCategoryId(1L);
        request.setLatitude(6.9271);
        request.setLongitude(79.8612);
        request.setDepartmentId(20L);

        when(securityUtils.getCurrentUser()).thenReturn(user);
        when(categoryRepository.findById(1L)).thenReturn(Optional.of(category));
        when(territoryService.resolveTerritoryForCoordinates(6.9271, 79.8612)).thenReturn(colombo);
        when(departmentRepository.findById(20L)).thenReturn(Optional.of(kandyDept));

        assertThrows(IllegalArgumentException.class, () -> issueService.createIssue(request));
        verify(issueRepository, never()).save(any());
    }

    @Test
    void shouldRejectCreateIssueWithMoreThanFiveImages() {
        CreateIssueRequest request = new CreateIssueRequest();
        request.setTitle("Flooded road");
        request.setDescription("Heavy flooding");
        request.setCategoryId(1L);

        List<MultipartFile> sixImages = List.of(
                new MockMultipartFile("images", "1.jpg", "image/jpeg", new byte[]{1}),
                new MockMultipartFile("images", "2.jpg", "image/jpeg", new byte[]{1}),
                new MockMultipartFile("images", "3.jpg", "image/jpeg", new byte[]{1}),
                new MockMultipartFile("images", "4.jpg", "image/jpeg", new byte[]{1}),
                new MockMultipartFile("images", "5.jpg", "image/jpeg", new byte[]{1}),
                new MockMultipartFile("images", "6.jpg", "image/jpeg", new byte[]{1})
        );

        assertThrows(IllegalArgumentException.class,
                () -> issueService.createIssueWithImages(request, sixImages));
        verify(issueRepository, never()).save(any());
    }

    @Test
    void shouldCreateIssueWithZeroAndFiveImages() {
        CreateIssueRequest request = new CreateIssueRequest();
        request.setTitle("Pothole");
        request.setDescription("Large pothole");
        request.setCategoryId(1L);

        when(securityUtils.getCurrentUser()).thenReturn(user);
        when(categoryRepository.findById(1L)).thenReturn(Optional.of(category));
        when(statusService.getOrCreateStatus(eq("REPORTED"), anyString())).thenReturn(reportedStatus);
        when(issueRepository.save(any(Issue.class))).thenReturn(issue);

        IssueResponse zeroRes = issueService.createIssueWithImages(request, List.of());
        assertNotNull(zeroRes);
        verify(issueImageService, never()).uploadIssueImages(any(), any());

        List<MultipartFile> fiveImages = List.of(
                new MockMultipartFile("images", "1.jpg", "image/jpeg", new byte[]{1}),
                new MockMultipartFile("images", "2.jpg", "image/jpeg", new byte[]{1}),
                new MockMultipartFile("images", "3.jpg", "image/jpeg", new byte[]{1}),
                new MockMultipartFile("images", "4.jpg", "image/jpeg", new byte[]{1}),
                new MockMultipartFile("images", "5.jpg", "image/jpeg", new byte[]{1})
        );
        IssueResponse fiveRes = issueService.createIssueWithImages(request, fiveImages);
        assertNotNull(fiveRes);
        verify(issueImageService).uploadIssueImages(1L, fiveImages);
    }

    @Test
    void shouldCreateIssueWithActiveExplicitTerritoryWithoutGps() {
        Territory activeTerritory = new Territory("Unawatuna", "CUSTOM", null, "{}");
        activeTerritory.setTerritoryId(5L);
        activeTerritory.setIsActive(true);

        CreateIssueRequest request = new CreateIssueRequest();
        request.setTitle("Street drain blocked");
        request.setDescription("Drain blocked near beach road");
        request.setCategoryId(1L);
        request.setTerritoryId(5L);

        when(securityUtils.getCurrentUser()).thenReturn(user);
        when(categoryRepository.findById(1L)).thenReturn(Optional.of(category));
        when(territoryRepository.findById(5L)).thenReturn(Optional.of(activeTerritory));
        when(statusService.getOrCreateStatus(eq("REPORTED"), anyString())).thenReturn(reportedStatus);
        when(issueRepository.save(any(Issue.class))).thenAnswer(inv -> {
            Issue saved = inv.getArgument(0);
            saved.setIssueId(88L);
            return saved;
        });

        IssueResponse response = issueService.createIssue(request);
        assertEquals(5L, response.getTerritoryId());
    }

    @Test
    void shouldRejectInactiveExplicitTerritoryWithoutGps() {
        Territory inactiveTerritory = new Territory("Draft Zone", "CUSTOM", null, "{}");
        inactiveTerritory.setTerritoryId(6L);
        inactiveTerritory.setIsActive(false);

        CreateIssueRequest request = new CreateIssueRequest();
        request.setTitle("Pothole");
        request.setDescription("Near junction");
        request.setCategoryId(1L);
        request.setTerritoryId(6L);

        when(securityUtils.getCurrentUser()).thenReturn(user);
        when(categoryRepository.findById(1L)).thenReturn(Optional.of(category));
        when(territoryRepository.findById(6L)).thenReturn(Optional.of(inactiveTerritory));

        assertThrows(IllegalArgumentException.class, () -> issueService.createIssue(request));
        verify(issueRepository, never()).save(any());
    }

    @Test
    void shouldRejectInactiveTerritoryReturnedForGpsCoordinates() {
        Territory inactiveTerritory = new Territory("Draft Zone", "CUSTOM", null, "{}");
        inactiveTerritory.setTerritoryId(6L);
        inactiveTerritory.setIsActive(false);

        CreateIssueRequest request = new CreateIssueRequest();
        request.setTitle("Pothole");
        request.setDescription("Near junction");
        request.setCategoryId(1L);
        request.setLatitude(6.90);
        request.setLongitude(79.85);

        when(securityUtils.getCurrentUser()).thenReturn(user);
        when(categoryRepository.findById(1L)).thenReturn(Optional.of(category));
        when(territoryService.resolveTerritoryForCoordinates(6.90, 79.85)).thenReturn(inactiveTerritory);

        assertThrows(IllegalArgumentException.class, () -> issueService.createIssue(request));
        verify(issueRepository, never()).save(any());
    }

    @Test
    void shouldCreateIssueWithoutCategory() {
        CreateIssueRequest request = new CreateIssueRequest();
        request.setTitle("Broken streetlight");
        request.setDescription("Dark street near fort");

        when(securityUtils.getCurrentUser()).thenReturn(user);
        when(statusService.getOrCreateStatus(eq("REPORTED"), anyString())).thenReturn(reportedStatus);
        when(issueRepository.save(any(Issue.class))).thenAnswer(inv -> {
            Issue saved = inv.getArgument(0);
            saved.setIssueId(99L);
            return saved;
        });

        IssueResponse response = issueService.createIssue(request);
        assertEquals(99L, response.getIssueId());
        assertNull(response.getCategoryId());
        assertNull(response.getCategoryName());
    }

    @Test
    void shouldReturnBatchImagesForEveryPaginatedFeedIssue() {
        Issue issue2 = new Issue();
        issue2.setIssueId(2L);
        issue2.setTitle("Flooded Road");
        issue2.setDescription("Waterlogging near market");
        issue2.setUser(otherUser);
        issue2.setStatus(reportedStatus);
        issue2.setVisibility(Visibility.PUBLIC);

        ImageResponse img1 = new ImageResponse();
        img1.setImageId(10L);
        img1.setIssueId(1L);
        img1.setImageUrl("https://res.cloudinary.com/demo/image/upload/v1/issue1_a.jpg");

        ImageResponse img2 = new ImageResponse();
        img2.setImageId(11L);
        img2.setIssueId(1L);
        img2.setImageUrl("https://res.cloudinary.com/demo/image/upload/v1/issue1_b.jpg");

        ImageResponse img3 = new ImageResponse();
        img3.setImageId(12L);
        img3.setIssueId(2L);
        img3.setImageUrl("https://res.cloudinary.com/demo/image/upload/v1/issue2_a.jpg");

        Page<Issue> page = new PageImpl<>(List.of(issue, issue2));
        when(securityUtils.getCurrentUser()).thenReturn(user);
        when(issueRepository.findAll(any(Specification.class), any(PageRequest.class))).thenReturn(page);
        when(upvoteRepository.countUpvotesByIssueIds(List.of(1L, 2L))).thenReturn(Collections.emptyList());
        when(commentRepository.countActiveCommentsByIssueIds(List.of(1L, 2L))).thenReturn(Collections.emptyList());
        when(upvoteRepository.findUpvotedIssueIdsByUserAndIssueIds(user.getUserId(), List.of(1L, 2L)))
                .thenReturn(Collections.emptyList());
        when(issueImageService.getImagesForIssueIds(List.of(1L, 2L)))
                .thenReturn(java.util.Map.of(
                        1L, List.of(img1, img2),
                        2L, List.of(img3)
                ));

        Page<IssueResponse> result = issueService.getIssues(
                null, null, null, null, null, null, null, null, PageRequest.of(0, 15));

        assertEquals(2, result.getContent().size());
        assertEquals(2, result.getContent().get(0).getImages().size());
        assertEquals("https://res.cloudinary.com/demo/image/upload/v1/issue1_a.jpg",
                result.getContent().get(0).getImages().get(0).getImageUrl());
        assertEquals("https://res.cloudinary.com/demo/image/upload/v1/issue1_b.jpg",
                result.getContent().get(0).getImages().get(1).getImageUrl());
        assertEquals(1, result.getContent().get(1).getImages().size());
        assertEquals("https://res.cloudinary.com/demo/image/upload/v1/issue2_a.jpg",
                result.getContent().get(1).getImages().get(0).getImageUrl());
    }
}
