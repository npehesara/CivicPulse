package civicpulse_backend.service;

import civicpulse_backend.dto.user.ChangePasswordRequest;
import civicpulse_backend.entity.User;
import civicpulse_backend.exception.ResourceNotFoundException;
import civicpulse_backend.repository.UserRepository;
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

@Service
public class PasswordChangeLaunchService {

    public static final long TICKET_TTL_SECONDS = 5 * 60L;
    public static final int MAX_FAILED_ATTEMPTS = 5;

    private static final class LaunchTicket {
        final Long userId;
        final Instant expiresAt;
        final AtomicInteger failedAttempts = new AtomicInteger(0);
        volatile boolean consumed = false;

        LaunchTicket(Long userId, Instant expiresAt) {
            this.userId = userId;
            this.expiresAt = expiresAt;
        }
    }

    private final UserService userService;
    private final UserRepository userRepository;
    private final SecureRandom secureRandom = new SecureRandom();
    private final ConcurrentHashMap<String, LaunchTicket> tickets = new ConcurrentHashMap<>();

    public PasswordChangeLaunchService(UserService userService, UserRepository userRepository) {
        this.userService = userService;
        this.userRepository = userRepository;
    }

    public String createLaunchTicketForCurrentUser() {
        User user = userService.getEligibleUserForPasswordChange();
        purgeExpired();

        byte[] bytes = new byte[32];
        secureRandom.nextBytes(bytes);
        String rawTicket = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        String hash = sha256Hex(rawTicket);

        tickets.put(hash, new LaunchTicket(user.getUserId(), Instant.now().plusSeconds(TICKET_TTL_SECONDS)));
        return rawTicket;
    }

    public boolean isTicketValid(String rawTicket) {
        if (rawTicket == null || rawTicket.isBlank()) return false;
        String hash = sha256Hex(rawTicket.trim());
        LaunchTicket ticket = tickets.get(hash);
        if (ticket == null) return false;
        if (ticket.consumed || ticket.expiresAt.isBefore(Instant.now())
                || ticket.failedAttempts.get() >= MAX_FAILED_ATTEMPTS) {
            tickets.remove(hash, ticket);
            return false;
        }
        return true;
    }

    @Transactional
    public void consumeAndChangePassword(String rawTicket, ChangePasswordRequest request) {
        if (rawTicket == null || rawTicket.isBlank()) {
            throw new IllegalArgumentException("Password change session has expired. Please reopen from Edit Profile.");
        }
        String hash = sha256Hex(rawTicket.trim());
        LaunchTicket ticket = tickets.get(hash);
        if (ticket == null) {
            throw new IllegalArgumentException("Password change session has expired. Please reopen from Edit Profile.");
        }

        synchronized (ticket) {
            if (ticket.consumed || ticket.expiresAt.isBefore(Instant.now())
                    || ticket.failedAttempts.get() >= MAX_FAILED_ATTEMPTS) {
                tickets.remove(hash, ticket);
                throw new IllegalArgumentException("Password change session has expired. Please reopen from Edit Profile.");
            }

            User user = userRepository.findById(ticket.userId)
                    .orElseThrow(() -> new ResourceNotFoundException("User not found"));

            try {
                userService.changePasswordForUser(user, request);
                ticket.consumed = true;
                tickets.remove(hash, ticket);
            } catch (RuntimeException ex) {
                int attempts = ticket.failedAttempts.incrementAndGet();
                if (attempts >= MAX_FAILED_ATTEMPTS) {
                    ticket.consumed = true;
                    tickets.remove(hash, ticket);
                }
                throw ex;
            }
        }
    }

    private void purgeExpired() {
        Instant now = Instant.now();
        tickets.entrySet().removeIf(e -> e.getValue().expiresAt.isBefore(now));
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
