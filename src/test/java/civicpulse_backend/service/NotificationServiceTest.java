package civicpulse_backend.service;

import civicpulse_backend.dto.notification.NotificationResponse;
import civicpulse_backend.entity.AccountStatus;
import civicpulse_backend.entity.Notification;
import civicpulse_backend.entity.NotificationType;
import civicpulse_backend.entity.Role;
import civicpulse_backend.entity.User;
import civicpulse_backend.exception.UnauthorizedOperationException;
import civicpulse_backend.repository.NotificationRepository;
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

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class NotificationServiceTest {

    @Mock
    private NotificationRepository notificationRepository;
    @Mock
    private SecurityUtils securityUtils;

    @InjectMocks
    private NotificationService notificationService;

    private User owner;
    private User otherUser;
    private Notification notification;

    @BeforeEach
    void setUp() {
        owner = new User("Owner", "owner@example.com", "hash", null, Role.CITIZEN, AccountStatus.ACTIVE);
        owner.setUserId(1L);

        otherUser = new User("Other", "other@example.com", "hash", null, Role.CITIZEN, AccountStatus.ACTIVE);
        otherUser.setUserId(2L);

        notification = new Notification();
        notification.setNotificationId(10L);
        notification.setUser(owner);
        notification.setTitle("Status Updated");
        notification.setMessage("Your issue is in progress");
        notification.setNotificationType(NotificationType.STATUS_UPDATED);
        notification.setIsRead(false);
        notification.setCreatedAt(LocalDateTime.now());
    }

    @Test
    void shouldReturnPagedNotificationsForCurrentUser() {
        when(securityUtils.getCurrentUser()).thenReturn(owner);
        when(notificationRepository.findByUser_UserIdOrderByCreatedAtDesc(eq(1L), any(PageRequest.class)))
                .thenReturn(new PageImpl<>(List.of(notification)));

        Page<NotificationResponse> page = notificationService.getCurrentUserNotificationsPaged(PageRequest.of(0, 20));
        assertEquals(1, page.getTotalElements());
        assertEquals("Status Updated", page.getContent().get(0).getTitle());
    }

    @Test
    void shouldBlockCrossUserNotificationMarkAsRead() {
        when(securityUtils.getCurrentUser()).thenReturn(otherUser);
        when(notificationRepository.findById(10L)).thenReturn(Optional.of(notification));

        assertThrows(UnauthorizedOperationException.class, () -> notificationService.markAsRead(10L));
        verify(notificationRepository, never()).save(any());
    }

    @Test
    void shouldMarkAllNotificationsAsReadForOwner() {
        when(securityUtils.getCurrentUser()).thenReturn(owner);
        when(notificationRepository.findByUser_UserIdAndIsReadFalseOrderByCreatedAtDesc(1L))
                .thenReturn(List.of(notification));

        notificationService.markAllAsRead();
        assertTrue(notification.getIsRead());
        verify(notificationRepository).saveAll(List.of(notification));
    }
}
