package civicpulse_backend.service;

import civicpulse_backend.entity.AccountStatus;
import civicpulse_backend.entity.Role;
import civicpulse_backend.entity.User;
import civicpulse_backend.exception.InvalidCredentialsException;
import civicpulse_backend.exception.ResourceNotFoundException;
import civicpulse_backend.exception.UnauthorizedOperationException;
import civicpulse_backend.repository.DepartmentRepository;
import civicpulse_backend.repository.UserRepository;
import civicpulse_backend.security.SecurityUtils;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Manages short-lived, single-use, SHA-256 hashed launch tickets for backend-hosted
 * Department password setup, Admin password reset, and Department self-service password change.
 *
 * <p>Limitation: Tickets are stored in an in-memory {@link ConcurrentHashMap} suitable for a
 * single Render backend instance. Multi-instance horizontal scaling would require a shared
 * external store (e.g. Redis or database table).
 */
@Service
public class DepartmentPasswordLaunchService {

    public static final long ADMIN_TICKET_TTL_SECONDS = 10 * 60L;
    public static final long SELF_CHANGE_TTL_SECONDS = 5 * 60L;
    public static final int MAX_FAILED_ATTEMPTS = 5;
    public static final int MAX_ACTIVE_TICKETS = 200;

    public enum TicketMode {
        ADMIN_SETUP_OR_RESET,
        DEPARTMENT_SELF_CHANGE
    }

    private static final class LaunchTicket {
        final TicketMode mode;
        final Long departmentId;
        final Long userId;
        final Instant expiresAt;
        final AtomicInteger failedAttempts = new AtomicInteger(0);
        volatile boolean consumed = false;

        LaunchTicket(TicketMode mode, Long departmentId, Long userId, Instant expiresAt) {
            this.mode = mode;
            this.departmentId = departmentId;
            this.userId = userId;
            this.expiresAt = expiresAt;
        }
    }

    private final DepartmentRepository departmentRepository;
    private final DepartmentService departmentService;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final SecurityUtils securityUtils;
    private final SecureRandom secureRandom = new SecureRandom();
    private final ConcurrentHashMap<String, LaunchTicket> tickets = new ConcurrentHashMap<>();

    public DepartmentPasswordLaunchService(
            DepartmentRepository departmentRepository,
            DepartmentService departmentService,
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            SecurityUtils securityUtils) {
        this.departmentRepository = departmentRepository;
        this.departmentService = departmentService;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.securityUtils = securityUtils;
    }

    public String createAdminLaunchTicket(Long departmentId) {
        purgeExpired();
        if (departmentId == null || !departmentRepository.existsById(departmentId)) {
            throw new ResourceNotFoundException("Department not found with id: " + departmentId);
        }
        return issueTicket(
                TicketMode.ADMIN_SETUP_OR_RESET,
                departmentId,
                null,
                ADMIN_TICKET_TTL_SECONDS
        );
    }

    public String createDepartmentSelfChangeTicket() {
        purgeExpired();
        User currentUser = securityUtils.getCurrentUser();
        if (currentUser.getRole() != Role.OFFICIAL) {
            throw new UnauthorizedOperationException("Only department official accounts can use this endpoint.");
        }
        if (currentUser.getAccountStatus() != AccountStatus.ACTIVE) {
            throw new UnauthorizedOperationException("Inactive department accounts cannot change their password.");
        }
        if (currentUser.getPasswordHash() == null || currentUser.getPasswordHash().isBlank()) {
            throw new IllegalArgumentException("Department account does not have a configured password.");
        }
        return issueTicket(
                TicketMode.DEPARTMENT_SELF_CHANGE,
                null,
                currentUser.getUserId(),
                SELF_CHANGE_TTL_SECONDS
        );
    }

    public boolean isTicketValid(String rawTicket, TicketMode expectedMode) {
        purgeExpired();
        if (rawTicket == null || rawTicket.isBlank() || expectedMode == null) {
            return false;
        }
        String hash = sha256Hex(rawTicket.trim());
        LaunchTicket ticket = tickets.get(hash);
        if (ticket == null || ticket.mode != expectedMode) {
            return false;
        }
        if (ticket.consumed || ticket.expiresAt.isBefore(Instant.now())
                || ticket.failedAttempts.get() >= MAX_FAILED_ATTEMPTS) {
            tickets.remove(hash, ticket);
            return false;
        }
        return true;
    }

    @Transactional
    public void completeAdminPasswordSetupOrReset(String rawTicket, String newPassword, String confirmPassword) {
        LaunchTicket ticket = getValidTicketOrThrow(
                rawTicket,
                TicketMode.ADMIN_SETUP_OR_RESET,
                "Password setup session is invalid or has expired. Please relaunch from the Admin portal."
        );
        String hash = sha256Hex(rawTicket.trim());

        synchronized (ticket) {
            ensureTicketActive(ticket, hash,
                    "Password setup session is invalid or has expired. Please relaunch from the Admin portal.");
            try {
                validateNewPassword(newPassword, confirmPassword);
                departmentService.provisionDepartmentAccount(ticket.departmentId, newPassword);
                ticket.consumed = true;
                tickets.remove(hash, ticket);
            } catch (RuntimeException ex) {
                recordFailure(ticket, hash);
                throw ex;
            }
        }
    }

    @Transactional
    public void completeDepartmentSelfPasswordChange(
            String rawTicket,
            String currentPassword,
            String newPassword,
            String confirmPassword) {
        LaunchTicket ticket = getValidTicketOrThrow(
                rawTicket,
                TicketMode.DEPARTMENT_SELF_CHANGE,
                "Password change session is invalid or has expired. Please reopen from the Department portal."
        );
        String hash = sha256Hex(rawTicket.trim());

        synchronized (ticket) {
            ensureTicketActive(ticket, hash,
                    "Password change session is invalid or has expired. Please reopen from the Department portal.");

            User user = userRepository.findById(ticket.userId)
                    .orElseThrow(() -> new ResourceNotFoundException("User not found"));

            try {
                if (user.getRole() != Role.OFFICIAL || user.getAccountStatus() != AccountStatus.ACTIVE) {
                    throw new UnauthorizedOperationException("Department account is not eligible to change password.");
                }
                if (currentPassword == null || currentPassword.isBlank()) {
                    throw new IllegalArgumentException("Current password is required");
                }
                if (user.getPasswordHash() == null || !passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
                    throw new InvalidCredentialsException("Current password is incorrect");
                }

                validateNewPassword(newPassword, confirmPassword);

                if (passwordEncoder.matches(newPassword, user.getPasswordHash())) {
                    throw new IllegalArgumentException("New password must be different from current password");
                }

                user.setPasswordHash(passwordEncoder.encode(newPassword));
                user.setTokenVersion((user.getTokenVersion() == null ? 0L : user.getTokenVersion()) + 1L);
                user.setPasswordChangedAt(Instant.now());
                userRepository.save(user);

                ticket.consumed = true;
                tickets.remove(hash, ticket);
            } catch (RuntimeException ex) {
                recordFailure(ticket, hash);
                throw ex;
            }
        }
    }

    private String issueTicket(TicketMode mode, Long departmentId, Long userId, long ttlSeconds) {
        if (tickets.size() >= MAX_ACTIVE_TICKETS) {
            throw new IllegalArgumentException("Too many password sessions in progress. Please try again shortly.");
        }
        byte[] bytes = new byte[32];
        secureRandom.nextBytes(bytes);
        String rawTicket = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        String hash = sha256Hex(rawTicket);
        tickets.put(hash, new LaunchTicket(mode, departmentId, userId, Instant.now().plusSeconds(ttlSeconds)));
        return rawTicket;
    }

    private LaunchTicket getValidTicketOrThrow(String rawTicket, TicketMode expectedMode, String expiredMessage) {
        purgeExpired();
        if (rawTicket == null || rawTicket.isBlank()) {
            throw new IllegalArgumentException(expiredMessage);
        }
        String hash = sha256Hex(rawTicket.trim());
        LaunchTicket ticket = tickets.get(hash);
        if (ticket == null || ticket.mode != expectedMode) {
            throw new IllegalArgumentException(expiredMessage);
        }
        return ticket;
    }

    private void ensureTicketActive(LaunchTicket ticket, String hash, String expiredMessage) {
        if (ticket.consumed || ticket.expiresAt.isBefore(Instant.now())
                || ticket.failedAttempts.get() >= MAX_FAILED_ATTEMPTS) {
            tickets.remove(hash, ticket);
            throw new IllegalArgumentException(expiredMessage);
        }
    }

    private void recordFailure(LaunchTicket ticket, String hash) {
        int attempts = ticket.failedAttempts.incrementAndGet();
        if (attempts >= MAX_FAILED_ATTEMPTS) {
            ticket.consumed = true;
            tickets.remove(hash, ticket);
        }
    }

    private void validateNewPassword(String newPassword, String confirmPassword) {
        if (newPassword == null || newPassword.isBlank()) {
            throw new IllegalArgumentException("Password cannot be blank or whitespace only");
        }
        if (newPassword.length() < 8 || newPassword.length() > 100) {
            throw new IllegalArgumentException("Password must be between 8 and 100 characters");
        }
        if (confirmPassword == null || !newPassword.equals(confirmPassword)) {
            throw new IllegalArgumentException("Password and confirm password do not match");
        }
    }

    private void purgeExpired() {
        Instant now = Instant.now();
        tickets.entrySet().removeIf(entry -> entry.getValue().expiresAt.isBefore(now));
    }

    public static String sha256Hex(String value) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }
}
