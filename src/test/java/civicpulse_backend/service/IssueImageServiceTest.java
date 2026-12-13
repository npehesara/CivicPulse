package civicpulse_backend.service;

import civicpulse_backend.dto.image.CloudinaryUploadResult;
import civicpulse_backend.dto.image.ImageResponse;
import civicpulse_backend.entity.*;
import civicpulse_backend.exception.UnauthorizedOperationException;
import civicpulse_backend.repository.IssueImageRepository;
import civicpulse_backend.repository.IssueRepository;
import civicpulse_backend.security.SecurityUtils;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class IssueImageServiceTest {

    @Mock
    private IssueImageRepository imageRepository;
    @Mock
    private IssueRepository issueRepository;
    @Mock
    private SecurityUtils securityUtils;
    @Mock
    private CloudinaryService cloudinaryService;

    @InjectMocks
    private IssueImageService issueImageService;

    private User citizen;
    private Issue issue;

    @BeforeEach
    void setUp() {
        citizen = new User("Citizen", "citizen@example.com", "hash", "0771112223", Role.CITIZEN, AccountStatus.ACTIVE);
        citizen.setUserId(1L);

        issue = new Issue();
        issue.setIssueId(10L);
        issue.setUser(citizen);
    }

    @Test
    void shouldUploadFiveImagesSuccessfully() {
        List<MultipartFile> files = List.of(
                new MockMultipartFile("files", "1.jpg", "image/jpeg", new byte[]{1, 2, 3}),
                new MockMultipartFile("files", "2.jpg", "image/jpeg", new byte[]{1, 2, 3}),
                new MockMultipartFile("files", "3.jpg", "image/jpeg", new byte[]{1, 2, 3}),
                new MockMultipartFile("files", "4.jpg", "image/jpeg", new byte[]{1, 2, 3}),
                new MockMultipartFile("files", "5.jpg", "image/jpeg", new byte[]{1, 2, 3})
        );

        when(issueRepository.findById(10L)).thenReturn(Optional.of(issue));
        when(securityUtils.getCurrentUser()).thenReturn(citizen);
        when(imageRepository.countByIssue_IssueId(10L)).thenReturn(0L);
        when(cloudinaryService.uploadIssueImage(any())).thenReturn(
                new CloudinaryUploadResult("https://res.cloudinary.com/demo/image/upload/v1/civicpulse/issues/test.jpg",
                        "civicpulse/issues/test", "jpg", 3L, 100, 100));
        when(imageRepository.save(any(IssueImage.class))).thenAnswer(inv -> {
            IssueImage img = inv.getArgument(0);
            img.setImageId(99L);
            return img;
        });

        List<ImageResponse> result = issueImageService.uploadIssueImages(10L, files);
        assertEquals(5, result.size());
        verify(cloudinaryService, times(5)).uploadIssueImage(any());
    }

    @Test
    void shouldRejectMoreThanFiveImages() {
        List<MultipartFile> files = List.of(
                new MockMultipartFile("files", "1.jpg", "image/jpeg", new byte[]{1}),
                new MockMultipartFile("files", "2.jpg", "image/jpeg", new byte[]{1}),
                new MockMultipartFile("files", "3.jpg", "image/jpeg", new byte[]{1}),
                new MockMultipartFile("files", "4.jpg", "image/jpeg", new byte[]{1}),
                new MockMultipartFile("files", "5.jpg", "image/jpeg", new byte[]{1}),
                new MockMultipartFile("files", "6.jpg", "image/jpeg", new byte[]{1})
        );

        when(issueRepository.findById(10L)).thenReturn(Optional.of(issue));
        when(securityUtils.getCurrentUser()).thenReturn(citizen);
        when(imageRepository.countByIssue_IssueId(10L)).thenReturn(0L);

        assertThrows(IllegalArgumentException.class,
                () -> issueImageService.uploadIssueImages(10L, files));
        verify(cloudinaryService, never()).uploadIssueImage(any());
    }

    @Test
    void shouldCleanupCloudinaryUploadsWhenSubsequentUploadFails() {
        List<MultipartFile> files = List.of(
                new MockMultipartFile("files", "1.jpg", "image/jpeg", new byte[]{1}),
                new MockMultipartFile("files", "2.jpg", "image/jpeg", new byte[]{2})
        );

        when(issueRepository.findById(10L)).thenReturn(Optional.of(issue));
        when(securityUtils.getCurrentUser()).thenReturn(citizen);
        when(imageRepository.countByIssue_IssueId(10L)).thenReturn(0L);
        when(cloudinaryService.uploadIssueImage(any()))
                .thenReturn(new CloudinaryUploadResult("https://res.cloudinary.com/demo/1.jpg",
                        "civicpulse/issues/1", "jpg", 1L, 10, 10))
                .thenThrow(new RuntimeException("Cloudinary outage"));
        when(imageRepository.save(any(IssueImage.class))).thenAnswer(inv -> inv.getArgument(0));

        assertThrows(RuntimeException.class,
                () -> issueImageService.uploadIssueImages(10L, files));
        verify(cloudinaryService).deleteImage("civicpulse/issues/1");
    }

    @Test
    void shouldReturnOrderedImagesForPublicIssueAndBlockPrivateAccess() {
        issue.setVisibility(Visibility.PUBLIC);
        IssueImage img1 = new IssueImage();
        img1.setImageId(1L);
        img1.setIssue(issue);
        img1.setImageUrl("https://res.cloudinary.com/demo/1.jpg");
        img1.setOriginalFilename("1.jpg");

        IssueImage img2 = new IssueImage();
        img2.setImageId(2L);
        img2.setIssue(issue);
        img2.setImageUrl("https://res.cloudinary.com/demo/2.jpg");
        img2.setOriginalFilename("2.jpg");

        when(issueRepository.findById(10L)).thenReturn(Optional.of(issue));
        when(imageRepository.findByIssue_IssueIdOrderByUploadedAtAscImageIdAsc(10L))
                .thenReturn(List.of(img1, img2));

        List<ImageResponse> images = issueImageService.getImagesForIssue(10L);
        assertEquals(2, images.size());
        assertEquals("https://res.cloudinary.com/demo/1.jpg", images.get(0).getImageUrl());
        assertEquals("https://res.cloudinary.com/demo/2.jpg", images.get(1).getImageUrl());

        // Now mark issue PRIVATE and verify unauthorized citizen is blocked
        issue.setVisibility(Visibility.PRIVATE);
        User otherCitizen = new User("Other", "other@example.com", "hash", null, Role.CITIZEN, AccountStatus.ACTIVE);
        otherCitizen.setUserId(2L);
        when(securityUtils.getCurrentUser()).thenReturn(otherCitizen);

        assertThrows(UnauthorizedOperationException.class, () -> issueImageService.getImagesForIssue(10L));
    }
}
