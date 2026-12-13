package civicpulse_backend.service;

import civicpulse_backend.dto.department.DepartmentResponse;
import civicpulse_backend.entity.AccountStatus;
import civicpulse_backend.entity.Role;
import civicpulse_backend.entity.User;
import civicpulse_backend.exception.InvalidCredentialsException;
import civicpulse_backend.exception.ResourceNotFoundException;
import civicpulse_backend.exception.UnauthorizedOperationException;
import civicpulse_backend.repository.DepartmentRepository;
import civicpulse_backend.repository.UserRepository;
import civicpulse_backend.security.SecurityUtils;
import civicpulse_backend.service.DepartmentPasswordLaunchService.TicketMode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class DepartmentPasswordLaunchServiceTest {

    @Mock
    private DepartmentRepository departmentRepository;

    @Mock
    private DepartmentService departmentService;

    @Mock
    private UserRepository userRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private SecurityUtils securityUtils;

    @InjectMocks
    private DepartmentPasswordLaunchService launchService;

    private User officialUser() {
        User user = new User();
        user.setUserId(42L);
        user.setEmail("dept.water@civicpulse.internal");
        user.setRole(Role.OFFICIAL);
        user.setAccountStatus(AccountStatus.ACTIVE);
        user.setPasswordHash("$2a$10$existinghash");
        user.setTokenVersion(2L);
        return user;
    }

    @Test
    void shouldCreateAndConsumeAdminSetupTicketOnce() {
        when(departmentRepository.existsById(10L)).thenReturn(true);
        when(departmentService.provisionDepartmentAccount(10L, "DeptPass123!"))
                .thenReturn(new DepartmentResponse());

        String ticket = launchService.createAdminLaunchTicket(10L);
        assertTrue(launchService.isTicketValid(ticket, TicketMode.ADMIN_SETUP_OR_RESET));
        assertFalse(launchService.isTicketValid(ticket, TicketMode.DEPARTMENT_SELF_CHANGE));

        launchService.completeAdminPasswordSetupOrReset(ticket, "DeptPass123!", "DeptPass123!");

        assertFalse(launchService.isTicketValid(ticket, TicketMode.ADMIN_SETUP_OR_RESET));
        assertThrows(IllegalArgumentException.class, () ->
                launchService.completeAdminPasswordSetupOrReset(ticket, "DeptPass123!", "DeptPass123!"));
        verify(departmentService, times(1)).provisionDepartmentAccount(10L, "DeptPass123!");
    }

    @Test
    void shouldRejectAdminTicketForMissingDepartment() {
        when(departmentRepository.existsById(999L)).thenReturn(false);

        assertThrows(ResourceNotFoundException.class, () ->
                launchService.createAdminLaunchTicket(999L));
    }

    @Test
    void shouldCreateAndConsumeDepartmentSelfChangeTicketAndInvalidateTokens() {
        User user = officialUser();
        when(securityUtils.getCurrentUser()).thenReturn(user);
        when(userRepository.findById(42L)).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("OldPass123!", "$2a$10$existinghash")).thenReturn(true);
        when(passwordEncoder.matches("NewPass123!", "$2a$10$existinghash")).thenReturn(false);
        when(passwordEncoder.encode("NewPass123!")).thenReturn("$2a$10$newhash");

        String ticket = launchService.createDepartmentSelfChangeTicket();
        assertTrue(launchService.isTicketValid(ticket, TicketMode.DEPARTMENT_SELF_CHANGE));
        assertFalse(launchService.isTicketValid(ticket, TicketMode.ADMIN_SETUP_OR_RESET));

        launchService.completeDepartmentSelfPasswordChange(ticket, "OldPass123!", "NewPass123!", "NewPass123!");

        assertEquals("$2a$10$newhash", user.getPasswordHash());
        assertEquals(3L, user.getTokenVersion());
        assertNotNull(user.getPasswordChangedAt());
        assertFalse(launchService.isTicketValid(ticket, TicketMode.DEPARTMENT_SELF_CHANGE));
        verify(userRepository, times(1)).save(user);
    }

    @Test
    void shouldRejectNonOfficialUserFromDepartmentSelfChangeLaunch() {
        User citizen = officialUser();
        citizen.setRole(Role.CITIZEN);
        when(securityUtils.getCurrentUser()).thenReturn(citizen);

        assertThrows(UnauthorizedOperationException.class, () ->
                launchService.createDepartmentSelfChangeTicket());
    }

    @Test
    void shouldRejectIncorrectCurrentPasswordAndLockAfterMaxAttempts() {
        User user = officialUser();
        when(securityUtils.getCurrentUser()).thenReturn(user);
        when(userRepository.findById(42L)).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("WrongPass!", "$2a$10$existinghash")).thenReturn(false);

        String ticket = launchService.createDepartmentSelfChangeTicket();

        for (int i = 0; i < DepartmentPasswordLaunchService.MAX_FAILED_ATTEMPTS; i++) {
            assertThrows(InvalidCredentialsException.class, () ->
                    launchService.completeDepartmentSelfPasswordChange(
                            ticket, "WrongPass!", "NewPass123!", "NewPass123!"));
        }

        assertFalse(launchService.isTicketValid(ticket, TicketMode.DEPARTMENT_SELF_CHANGE));
        assertThrows(IllegalArgumentException.class, () ->
                launchService.completeDepartmentSelfPasswordChange(
                        ticket, "OldPass123!", "NewPass123!", "NewPass123!"));
        verify(userRepository, never()).save(any());
    }

    @Test
    void shouldAllowOnlyOneConcurrentConsumptionOfAdminTicket() throws Exception {
        when(departmentRepository.existsById(10L)).thenReturn(true);
        when(departmentService.provisionDepartmentAccount(10L, "DeptPass123!"))
                .thenReturn(new DepartmentResponse());

        String ticket = launchService.createAdminLaunchTicket(10L);

        int threads = 4;
        ExecutorService executor = Executors.newFixedThreadPool(threads);
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger successes = new AtomicInteger(0);
        AtomicInteger failures = new AtomicInteger(0);

        List<Callable<Void>> tasks = new ArrayList<>();
        for (int i = 0; i < threads; i++) {
            tasks.add(() -> {
                ready.countDown();
                start.await();
                try {
                    launchService.completeAdminPasswordSetupOrReset(ticket, "DeptPass123!", "DeptPass123!");
                    successes.incrementAndGet();
                } catch (IllegalArgumentException ex) {
                    failures.incrementAndGet();
                }
                return null;
            });
        }

        List<Future<Void>> futures = new ArrayList<>();
        for (Callable<Void> task : tasks) {
            futures.add(executor.submit(task));
        }
        ready.await();
        start.countDown();
        for (Future<Void> future : futures) {
            future.get();
        }
        executor.shutdown();

        assertEquals(1, successes.get());
        assertEquals(threads - 1, failures.get());
        verify(departmentService, times(1)).provisionDepartmentAccount(10L, "DeptPass123!");
    }
}
