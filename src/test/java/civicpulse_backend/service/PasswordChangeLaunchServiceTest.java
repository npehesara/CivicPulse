package civicpulse_backend.service;

import civicpulse_backend.dto.user.ChangePasswordRequest;
import civicpulse_backend.entity.AccountStatus;
import civicpulse_backend.entity.Role;
import civicpulse_backend.entity.User;
import civicpulse_backend.exception.InvalidCredentialsException;
import civicpulse_backend.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PasswordChangeLaunchServiceTest {

    @Mock
    private UserService userService;
    @Mock
    private UserRepository userRepository;

    private PasswordChangeLaunchService launchService;
    private User citizen;

    @BeforeEach
    void setUp() {
        launchService = new PasswordChangeLaunchService(userService, userRepository);
        citizen = new User("Citizen", "citizen@example.com", "bcryptHash", null, Role.CITIZEN, AccountStatus.ACTIVE);
        citizen.setUserId(1L);
    }

    @Test
    void shouldCreateSingleUseLaunchTicketAndConsumeOnSuccess() {
        when(userService.getEligibleUserForPasswordChange()).thenReturn(citizen);
        when(userRepository.findById(1L)).thenReturn(Optional.of(citizen));

        String ticket = launchService.createLaunchTicketForCurrentUser();
        assertNotNull(ticket);
        assertTrue(launchService.isTicketValid(ticket));

        ChangePasswordRequest req = new ChangePasswordRequest();
        req.setCurrentPassword("OldPass123");
        req.setNewPassword("NewStrongPass99");
        req.setConfirmPassword("NewStrongPass99");

        launchService.consumeAndChangePassword(ticket, req);
        verify(userService).changePasswordForUser(citizen, req);

        // Single-use: ticket must now be invalid and rejected on reuse
        assertFalse(launchService.isTicketValid(ticket));
        assertThrows(IllegalArgumentException.class, () -> launchService.consumeAndChangePassword(ticket, req));
    }

    @Test
    void shouldLockOutTicketAfterMaxFailedAttempts() {
        when(userService.getEligibleUserForPasswordChange()).thenReturn(citizen);
        when(userRepository.findById(1L)).thenReturn(Optional.of(citizen));
        doThrow(new InvalidCredentialsException("Current password is incorrect"))
                .when(userService).changePasswordForUser(eq(citizen), any());

        String ticket = launchService.createLaunchTicketForCurrentUser();
        ChangePasswordRequest req = new ChangePasswordRequest();
        req.setCurrentPassword("WrongPass");
        req.setNewPassword("NewStrongPass99");
        req.setConfirmPassword("NewStrongPass99");

        for (int i = 0; i < PasswordChangeLaunchService.MAX_FAILED_ATTEMPTS; i++) {
            assertThrows(InvalidCredentialsException.class, () -> launchService.consumeAndChangePassword(ticket, req));
        }

        // After 5 failed attempts, ticket is evicted and locked out
        assertFalse(launchService.isTicketValid(ticket));
        assertThrows(IllegalArgumentException.class, () -> launchService.consumeAndChangePassword(ticket, req));
    }

    @Test
    void shouldRejectBlankAndUnknownTickets() {
        ChangePasswordRequest req = new ChangePasswordRequest("OldPass123", "NewStrongPass99", "NewStrongPass99");
        assertFalse(launchService.isTicketValid(null));
        assertFalse(launchService.isTicketValid("   "));
        assertFalse(launchService.isTicketValid("unknown-ticket"));
        assertThrows(IllegalArgumentException.class, () -> launchService.consumeAndChangePassword(null, req));
        assertThrows(IllegalArgumentException.class, () -> launchService.consumeAndChangePassword("unknown-ticket", req));
        verify(userService, never()).changePasswordForUser(any(), any());
    }

    @Test
    void shouldAllowOnlyOneConcurrentSubmissionToConsumeTicket() throws Exception {
        when(userService.getEligibleUserForPasswordChange()).thenReturn(citizen);
        when(userRepository.findById(1L)).thenReturn(Optional.of(citizen));

        String ticket = launchService.createLaunchTicketForCurrentUser();
        ChangePasswordRequest req = new ChangePasswordRequest("OldPass123", "NewStrongPass99", "NewStrongPass99");

        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger successCount = new AtomicInteger(0);
        AtomicInteger failureCount = new AtomicInteger(0);

        Runnable task = () -> {
            ready.countDown();
            try {
                start.await();
                launchService.consumeAndChangePassword(ticket, req);
                successCount.incrementAndGet();
            } catch (Exception e) {
                failureCount.incrementAndGet();
            }
        };

        Future<?> f1 = pool.submit(task);
        Future<?> f2 = pool.submit(task);
        ready.await();
        start.countDown();
        f1.get();
        f2.get();
        pool.shutdown();

        assertEquals(1, successCount.get());
        assertEquals(1, failureCount.get());
        verify(userService, times(1)).changePasswordForUser(citizen, req);
    }
}
