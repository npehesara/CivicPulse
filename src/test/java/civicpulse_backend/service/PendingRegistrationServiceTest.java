package civicpulse_backend.service;

import civicpulse_backend.dto.auth.AuthResponse;
import civicpulse_backend.dto.auth.PendingRegistrationRequest;
import civicpulse_backend.dto.auth.RegisterRequest;
import civicpulse_backend.dto.auth.UserResponse;
import civicpulse_backend.entity.AccountStatus;
import civicpulse_backend.entity.Role;
import civicpulse_backend.exception.DuplicateEmailException;
import civicpulse_backend.exception.ResourceNotFoundException;
import civicpulse_backend.repository.TerritoryRepository;
import civicpulse_backend.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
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
class PendingRegistrationServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private TerritoryRepository territoryRepository;

    @Mock
    private AuthService authService;

    @InjectMocks
    private PendingRegistrationService pendingRegistrationService;

    private PendingRegistrationRequest validRequest() {
        PendingRegistrationRequest req = new PendingRegistrationRequest();
        req.setFullName("Jane Citizen");
        req.setEmail("Jane@Example.com");
        req.setPhoneNumber("0771234567");
        req.setTerritoryId(7L);
        req.setHomeLatitude(6.0535);
        req.setHomeLongitude(80.2210);
        return req;
    }

    @Test
    void shouldCreateAndCompletePendingRegistrationOnce() {
        when(userRepository.existsByEmail("jane@example.com")).thenReturn(false);
        when(territoryRepository.existsById(7L)).thenReturn(true);

        UserResponse userResponse = new UserResponse(1L, "Jane Citizen", "jane@example.com", "0771234567",
                null, Role.CITIZEN, AccountStatus.ACTIVE, 7L, "Galle", LocalDateTime.now());
        when(authService.register(any(RegisterRequest.class), any()))
                .thenReturn(new AuthResponse("jwt-123", "User registered successfully", userResponse));

        byte[] jpegHeader = new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0};
        MockMultipartFile image = new MockMultipartFile("profileImage", "avatar.jpg", "image/jpeg", jpegHeader);
        String ticket = pendingRegistrationService.createPendingRegistration(validRequest(), image);

        assertNotNull(ticket);
        assertTrue(pendingRegistrationService.isTicketValid(ticket));

        AuthResponse response = pendingRegistrationService.completeRegistration(ticket, "Password123!", "Password123!");
        assertEquals("jwt-123", response.getToken());
        assertFalse(pendingRegistrationService.isTicketValid(ticket));

        assertThrows(IllegalArgumentException.class, () ->
                pendingRegistrationService.completeRegistration(ticket, "Password123!", "Password123!"));

        verify(authService, times(1)).register(any(RegisterRequest.class), any());
    }

    @Test
    void shouldRejectDuplicateEmailWhenCreatingPendingRegistration() {
        when(userRepository.existsByEmail("jane@example.com")).thenReturn(true);

        assertThrows(DuplicateEmailException.class, () ->
                pendingRegistrationService.createPendingRegistration(validRequest(), null));
        verifyNoInteractions(authService);
    }

    @Test
    void shouldRejectMissingOrUnknownTerritory() {
        when(userRepository.existsByEmail("jane@example.com")).thenReturn(false);
        when(territoryRepository.existsById(7L)).thenReturn(false);

        assertThrows(ResourceNotFoundException.class, () ->
                pendingRegistrationService.createPendingRegistration(validRequest(), null));

        PendingRegistrationRequest noTerritory = validRequest();
        noTerritory.setTerritoryId(null);
        noTerritory.setRegisteredTerritoryId(null);
        assertThrows(IllegalArgumentException.class, () ->
                pendingRegistrationService.createPendingRegistration(noTerritory, null));
    }

    @Test
    void shouldLockTicketAfterMaxFailedPasswordAttempts() {
        when(userRepository.existsByEmail("jane@example.com")).thenReturn(false);
        when(territoryRepository.existsById(7L)).thenReturn(true);

        String ticket = pendingRegistrationService.createPendingRegistration(validRequest(), null);

        for (int i = 0; i < PendingRegistrationService.MAX_FAILED_ATTEMPTS; i++) {
            assertThrows(IllegalArgumentException.class, () ->
                    pendingRegistrationService.completeRegistration(ticket, "short", "short"));
        }

        assertFalse(pendingRegistrationService.isTicketValid(ticket));
        assertThrows(IllegalArgumentException.class, () ->
                pendingRegistrationService.completeRegistration(ticket, "ValidPass123!", "ValidPass123!"));
        verifyNoInteractions(authService);
    }

    @Test
    void shouldRejectUnknownAndInvalidTickets() {
        assertFalse(pendingRegistrationService.isTicketValid(null));
        assertFalse(pendingRegistrationService.isTicketValid("   "));
        assertFalse(pendingRegistrationService.isTicketValid("unknown-ticket"));

        assertThrows(IllegalArgumentException.class, () ->
                pendingRegistrationService.completeRegistration("unknown-ticket", "ValidPass123!", "ValidPass123!"));
    }

    @Test
    void shouldAllowOnlyOneConcurrentCompletionPerTicket() throws Exception {
        when(userRepository.existsByEmail("jane@example.com")).thenReturn(false);
        when(territoryRepository.existsById(7L)).thenReturn(true);

        UserResponse userResponse = new UserResponse(1L, "Jane Citizen", "jane@example.com", "0771234567",
                null, Role.CITIZEN, AccountStatus.ACTIVE, 7L, "Galle", LocalDateTime.now());
        when(authService.register(any(RegisterRequest.class), any()))
                .thenReturn(new AuthResponse("jwt-123", "User registered successfully", userResponse));

        String ticket = pendingRegistrationService.createPendingRegistration(validRequest(), null);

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
                    pendingRegistrationService.completeRegistration(ticket, "Password123!", "Password123!");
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
        verify(authService, times(1)).register(any(RegisterRequest.class), any());
    }

    @Test
    void shouldRejectNonImageProfileUpload() {
        when(userRepository.existsByEmail("jane@example.com")).thenReturn(false);
        when(territoryRepository.existsById(7L)).thenReturn(true);

        MockMultipartFile nonImage = new MockMultipartFile("profileImage", "script.txt", "text/plain", "hello".getBytes());

        assertThrows(IllegalArgumentException.class, () ->
                pendingRegistrationService.createPendingRegistration(validRequest(), nonImage));
    }

    @Test
    void shouldCapPendingRegistrationsPerEmail() {
        when(userRepository.existsByEmail("jane@example.com")).thenReturn(false);
        when(territoryRepository.existsById(7L)).thenReturn(true);

        for (int i = 0; i < PendingRegistrationService.MAX_PENDING_PER_EMAIL; i++) {
            assertNotNull(pendingRegistrationService.createPendingRegistration(validRequest(), null));
        }

        assertThrows(IllegalArgumentException.class, () ->
                pendingRegistrationService.createPendingRegistration(validRequest(), null));
    }

    @Test
    void shouldRejectConcurrentCompletionAcrossDifferentTicketsForSameEmail() throws Exception {
        when(userRepository.existsByEmail("jane@example.com")).thenReturn(false);
        when(territoryRepository.existsById(7L)).thenReturn(true);

        String ticket1 = pendingRegistrationService.createPendingRegistration(validRequest(), null);
        String ticket2 = pendingRegistrationService.createPendingRegistration(validRequest(), null);

        UserResponse userResponse = new UserResponse(1L, "Jane Citizen", "jane@example.com", "0771234567",
                null, Role.CITIZEN, AccountStatus.ACTIVE, 7L, "Galle", LocalDateTime.now());

        CountDownLatch insideRegister = new CountDownLatch(1);
        CountDownLatch allowFinish = new CountDownLatch(1);

        when(authService.register(any(RegisterRequest.class), any())).thenAnswer(inv -> {
            insideRegister.countDown();
            allowFinish.await();
            return new AuthResponse("jwt-123", "User registered successfully", userResponse);
        });

        ExecutorService executor = Executors.newFixedThreadPool(2);
        Future<AuthResponse> first = executor.submit(() ->
                pendingRegistrationService.completeRegistration(ticket1, "Password123!", "Password123!"));

        insideRegister.await();

        Future<Throwable> secondError = executor.submit(() -> {
            try {
                pendingRegistrationService.completeRegistration(ticket2, "Password123!", "Password123!");
                return null;
            } catch (Throwable t) {
                return t;
            }
        });

        Throwable err = secondError.get();
        allowFinish.countDown();
        assertNotNull(first.get());
        assertInstanceOf(DuplicateEmailException.class, err);
        verify(authService, times(1)).register(any(RegisterRequest.class), any());
        executor.shutdown();
    }

    @Test
    void shouldAcceptValidPngWithOctetStreamContentTypeAndRejectDisguisedPdf() {
        when(userRepository.existsByEmail("jane@example.com")).thenReturn(false);
        when(territoryRepository.existsById(7L)).thenReturn(true);

        byte[] pngHeader = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A};
        MockMultipartFile pngOctet = new MockMultipartFile(
                "profileImage", "photo.png", "application/octet-stream", pngHeader);
        assertNotNull(pendingRegistrationService.createPendingRegistration(validRequest(), pngOctet));

        byte[] pdfBytes = "%PDF-1.4 disguised".getBytes();
        MockMultipartFile fakePng = new MockMultipartFile(
                "profileImage", "fake.png", "image/png", pdfBytes);
        assertThrows(IllegalArgumentException.class, () ->
                pendingRegistrationService.createPendingRegistration(validRequest(), fakePng));
    }
}
