package civicpulse_backend.service;

import civicpulse_backend.dto.image.CloudinaryUploadResult;
import civicpulse_backend.dto.resolution.CreateResolutionRequest;
import civicpulse_backend.dto.resolution.ResolutionResponse;
import civicpulse_backend.entity.*;
import civicpulse_backend.exception.ConflictException;
import civicpulse_backend.exception.ImageUploadException;
import civicpulse_backend.exception.UnauthorizedOperationException;
import civicpulse_backend.repository.DepartmentRepository;
import civicpulse_backend.repository.IssueRepository;
import civicpulse_backend.repository.ResolutionRepository;
import civicpulse_backend.security.SecurityUtils;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ResolutionServiceTest {

    @Mock
    private ResolutionRepository resolutionRepository;
    @Mock
    private IssueRepository issueRepository;
    @Mock
    private DepartmentRepository departmentRepository;
    @Mock
    private CloudinaryService cloudinaryService;
    @Mock
    private IssueStatusService statusService;
    @Mock
    private NotificationService notificationService;
    @Mock
    private SecurityUtils securityUtils;

    @InjectMocks
    private ResolutionService resolutionService;

    private User official;
    private User otherOfficial;
    private User citizen;
    private Department assignedDept;
    private Department otherDept;
    private Issue issue;
    private Resolution resolution;

    @BeforeEach
    void setUp() {
        official = new User("Official Jane", "jane@gov.lk", "hash", null, Role.OFFICIAL, AccountStatus.ACTIVE);
        official.setUserId(2L);

        otherOfficial = new User("Official Mark", "mark@gov.lk", "hash", null, Role.OFFICIAL, AccountStatus.ACTIVE);
        otherOfficial.setUserId(3L);

        citizen = new User("Citizen Bob", "bob@example.com", "hash", null, Role.CITIZEN, AccountStatus.ACTIVE);
        citizen.setUserId(1L);

        assignedDept = new Department();
        assignedDept.setDepartmentId(3L);
        assignedDept.setDepartmentName("Water Board");
        assignedDept.setOfficialUser(official);

        otherDept = new Department();
        otherDept.setDepartmentId(9L);
        otherDept.setDepartmentName("Roads Dept");
        otherDept.setOfficialUser(otherOfficial);

        issue = new Issue();
        issue.setIssueId(1L);
        issue.setTitle("Water Leak");
        issue.setUser(citizen);
        issue.setDepartment(assignedDept);
        issue.setVisibility(Visibility.PUBLIC);

        resolution = new Resolution("Pipe repaired successfully", "https://image.url/proof.jpg", issue, official);
        resolution.setResolutionId(10L);
        resolution.setResolvedAt(LocalDateTime.now());

        lenient().when(departmentRepository.findByOfficialUser_UserId(2L)).thenReturn(Optional.of(assignedDept));
        lenient().when(departmentRepository.findByOfficialUser_UserId(3L)).thenReturn(Optional.of(otherDept));
    }

    @Test
    void shouldCreateResolutionSuccessfully() {
        CreateResolutionRequest request = new CreateResolutionRequest("Pipe repaired successfully", "https://image.url/proof.jpg");
        when(issueRepository.findById(1L)).thenReturn(Optional.of(issue));
        when(securityUtils.getCurrentUser()).thenReturn(official);
        when(resolutionRepository.existsByIssue_IssueId(1L)).thenReturn(false);
        when(resolutionRepository.save(any(Resolution.class))).thenReturn(resolution);
        when(statusService.getOrCreateStatus(eq("RESOLVED"), anyString())).thenReturn(new IssueStatus("RESOLVED", "Resolved"));

        ResolutionResponse response = resolutionService.createResolution(1L, request);
        assertNotNull(response);
        assertEquals(10L, response.getResolutionId());
        assertEquals("Pipe repaired successfully", response.getResolutionDescription());
        verify(issueRepository).save(issue);
        verify(notificationService).createNotification(eq(citizen), eq(issue), anyString(), anyString(), eq(NotificationType.ISSUE_RESOLVED));
    }

    @Test
    void shouldPreventDuplicateResolution() {
        CreateResolutionRequest request = new CreateResolutionRequest("Another fix", null);
        when(issueRepository.findById(1L)).thenReturn(Optional.of(issue));
        when(securityUtils.getCurrentUser()).thenReturn(official);
        when(resolutionRepository.existsByIssue_IssueId(1L)).thenReturn(true);

        assertThrows(ConflictException.class, () -> resolutionService.createResolution(1L, request));
    }

    @Test
    void shouldPreventCitizenFromCreatingResolution() {
        CreateResolutionRequest request = new CreateResolutionRequest("Fixed it myself", null);
        when(issueRepository.findById(1L)).thenReturn(Optional.of(issue));
        when(securityUtils.getCurrentUser()).thenReturn(citizen);

        assertThrows(UnauthorizedOperationException.class, () -> resolutionService.createResolution(1L, request));
    }

    @Test
    void shouldCreateResolutionWithSingleAndMultipleImages() {
        MockMultipartFile img1 = new MockMultipartFile("images", "done1.jpg", "image/jpeg", "img1".getBytes());
        MockMultipartFile img2 = new MockMultipartFile("images", "done2.png", "image/png", "img2".getBytes());

        when(issueRepository.findById(1L)).thenReturn(Optional.of(issue));
        when(securityUtils.getCurrentUser()).thenReturn(official);
        when(resolutionRepository.existsByIssue_IssueId(1L)).thenReturn(false);
        when(cloudinaryService.uploadResolutionImage(img1))
                .thenReturn(new CloudinaryUploadResult("https://res.cloudinary.com/demo/done1.jpg", "civicpulse/resolutions/done1", "jpg", 4L, 100, 100));
        when(cloudinaryService.uploadResolutionImage(img2))
                .thenReturn(new CloudinaryUploadResult("https://res.cloudinary.com/demo/done2.png", "civicpulse/resolutions/done2", "png", 4L, 100, 100));
        when(resolutionRepository.save(any(Resolution.class))).thenAnswer(inv -> {
            Resolution r = inv.getArgument(0);
            r.setResolutionId(22L);
            return r;
        });
        when(statusService.getOrCreateStatus(eq("RESOLVED"), anyString())).thenReturn(new IssueStatus("RESOLVED", "Resolved"));

        ResolutionResponse response = resolutionService.createResolutionWithImages(
                1L, "Work completed", List.of(img1, img2));

        assertEquals(22L, response.getResolutionId());
        assertEquals("https://res.cloudinary.com/demo/done1.jpg", response.getResolutionImage());
        assertEquals(2, response.getResolutionImages().size());
        assertEquals("https://res.cloudinary.com/demo/done2.png", response.getResolutionImages().get(1).getImageUrl());
    }

    @Test
    void shouldRejectMoreThanFiveResolutionImages() {
        List<MockMultipartFile> tooMany = List.of(
                new MockMultipartFile("images", "1.jpg", "image/jpeg", "1".getBytes()),
                new MockMultipartFile("images", "2.jpg", "image/jpeg", "2".getBytes()),
                new MockMultipartFile("images", "3.jpg", "image/jpeg", "3".getBytes()),
                new MockMultipartFile("images", "4.jpg", "image/jpeg", "4".getBytes()),
                new MockMultipartFile("images", "5.jpg", "image/jpeg", "5".getBytes()),
                new MockMultipartFile("images", "6.jpg", "image/jpeg", "6".getBytes())
        );

        assertThrows(IllegalArgumentException.class, () ->
                resolutionService.createResolutionWithImages(1L, "Work completed", List.copyOf(tooMany)));
        verifyNoInteractions(cloudinaryService);
    }

    @Test
    void shouldRejectUnassignedDepartmentOfficialFromUploadingResolutionEvidence() {
        MockMultipartFile img = new MockMultipartFile("images", "done.jpg", "image/jpeg", "img".getBytes());
        when(issueRepository.findById(1L)).thenReturn(Optional.of(issue));
        when(securityUtils.getCurrentUser()).thenReturn(otherOfficial);

        assertThrows(UnauthorizedOperationException.class, () ->
                resolutionService.createResolutionWithImages(1L, "Work completed", List.of(img)));
        verifyNoInteractions(cloudinaryService);
    }

    @Test
    void shouldCleanUpCloudinaryImagesIfDatabaseSaveFails() {
        MockMultipartFile img = new MockMultipartFile("images", "done.jpg", "image/jpeg", "img".getBytes());
        when(issueRepository.findById(1L)).thenReturn(Optional.of(issue));
        when(securityUtils.getCurrentUser()).thenReturn(official);
        when(resolutionRepository.existsByIssue_IssueId(1L)).thenReturn(false);
        when(cloudinaryService.uploadResolutionImage(img))
                .thenReturn(new CloudinaryUploadResult("https://res.cloudinary.com/demo/done.jpg", "civicpulse/resolutions/done", "jpg", 3L, 100, 100));
        when(resolutionRepository.save(any(Resolution.class))).thenThrow(new RuntimeException("DB write failed"));

        assertThrows(RuntimeException.class, () ->
                resolutionService.createResolutionWithImages(1L, "Work completed", List.of(img)));
        verify(cloudinaryService).deleteImage("civicpulse/resolutions/done");
    }

    @Test
    void shouldHideResolutionPhotosFromCitizensBeforeIssueIsResolvedAndShowAfterResolved() {
        ResolutionImage resImg = new ResolutionImage(
                "https://res.cloudinary.com/demo/done.jpg",
                "civicpulse/resolutions/done",
                "done.jpg",
                123L,
                resolution
        );
        resolution.getResolutionImages().add(resImg);

        issue.setStatus(new IssueStatus("IN_PROGRESS", "In progress"));
        when(issueRepository.findById(1L)).thenReturn(Optional.of(issue));
        when(securityUtils.getCurrentUser()).thenReturn(citizen);
        when(resolutionRepository.findByIssue_IssueId(1L)).thenReturn(Optional.of(resolution));

        ResolutionResponse beforeResolved = resolutionService.getResolutionForIssue(1L);
        assertNull(beforeResolved.getResolutionImage());
        assertTrue(beforeResolved.getResolutionImages().isEmpty());

        issue.setStatus(new IssueStatus("RESOLVED", "Resolved"));
        ResolutionResponse afterResolved = resolutionService.getResolutionForIssue(1L);
        assertEquals("https://image.url/proof.jpg", afterResolved.getResolutionImage());
        assertEquals(1, afterResolved.getResolutionImages().size());
    }

    @Test
    void shouldPropagateCloudinaryValidationFailure() {
        MockMultipartFile invalid = new MockMultipartFile("images", "bad.txt", "text/plain", "text".getBytes());
        when(issueRepository.findById(1L)).thenReturn(Optional.of(issue));
        when(securityUtils.getCurrentUser()).thenReturn(official);
        when(resolutionRepository.existsByIssue_IssueId(1L)).thenReturn(false);
        when(cloudinaryService.uploadResolutionImage(invalid))
                .thenThrow(new ImageUploadException("Unsupported image content type"));

        assertThrows(ImageUploadException.class, () ->
                resolutionService.createResolutionWithImages(1L, "Work completed", List.of(invalid)));
    }
}
