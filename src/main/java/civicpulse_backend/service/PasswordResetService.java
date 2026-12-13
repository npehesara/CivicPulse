package civicpulse_backend.service;

import civicpulse_backend.entity.AccountStatus;
import civicpulse_backend.entity.PasswordResetToken;
import civicpulse_backend.entity.Role;
import civicpulse_backend.entity.User;
import civicpulse_backend.repository.PasswordResetTokenRepository;
import civicpulse_backend.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.ArrayDeque;
import java.util.Base64;
import java.util.Deque;
import java.util.HexFormat;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class PasswordResetService {

    private static final Logger log = LoggerFactory.getLogger(PasswordResetService.class);

    public static final int TOKEN_EXPIRY_MINUTES = 15;
    public static final int MAX_FAILED_TOKEN_ATTEMPTS = 5;
    public static final int MAX_REQUESTS_PER_EMAIL = 3;
    public static final int MAX_REQUESTS_PER_IP = 5;
    public static final int MAX_INVALID_TOKEN_CHECKS_PER_IP = 10;
    private static final long RATE_LIMIT_WINDOW_SECONDS = 15 * 60L;

    public static final String GENERIC_REQUEST_MESSAGE =
            "If an eligible account exists for this email, a password reset verification link has been sent.";

    private final UserRepository userRepository;
    private final PasswordResetTokenRepository tokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final ObjectProvider<JavaMailSender> mailSenderProvider;
    private final SecureRandom secureRandom = new SecureRandom();

    private final ConcurrentHashMap<String, Deque<Instant>> emailRateLimiter = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, Deque<Instant>> ipRateLimiter = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, Deque<Instant>> invalidAttemptIpLimiter = new ConcurrentHashMap<>();

    @Value("${civicpulse.app.base-url:http://localhost:8080}")
    private String appBaseUrl;

    @Value("${spring.mail.host:}")
    private String mailHost;

    @Value("${civicpulse.mail.from:no-reply@civicpulse.app}")
    private String mailFrom;

    public PasswordResetService(
            UserRepository userRepository,
            PasswordResetTokenRepository tokenRepository,
            PasswordEncoder passwordEncoder,
            ObjectProvider<JavaMailSender> mailSenderProvider) {
        this.userRepository = userRepository;
        this.tokenRepository = tokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.mailSenderProvider = mailSenderProvider;
    }

    @Transactional
    public String requestPasswordReset(String rawEmail, String clientIp) {
        String normalizedEmail = rawEmail == null ? "" : rawEmail.trim().toLowerCase();
        String safeIp = normalizeIp(clientIp);

        checkRateLimit(ipRateLimiter, safeIp, MAX_REQUESTS_PER_IP,
                "Too many password reset requests from this network. Please try again later.");
        checkRateLimit(emailRateLimiter, normalizedEmail, MAX_REQUESTS_PER_EMAIL,
                "Too many password reset requests for this email. Please try again later.");

        Optional<User> userOpt = userRepository.findByEmail(normalizedEmail);
        if (userOpt.isEmpty()) {
            return GENERIC_REQUEST_MESSAGE;
        }

        User user = userOpt.get();
        if (!isEligibleForPasswordReset(user)) {
            return GENERIC_REQUEST_MESSAGE;
        }

        // Invalidate any previous unused reset tokens for this user
        tokenRepository.invalidateActiveTokensForUser(user.getUserId());

        String rawToken = generateSecureToken();
        String tokenHash = sha256Hex(rawToken);

        PasswordResetToken resetToken = new PasswordResetToken();
        resetToken.setUser(user);
        resetToken.setTokenHash(tokenHash);
        resetToken.setExpiresAt(LocalDateTime.now().plusMinutes(TOKEN_EXPIRY_MINUTES));
        resetToken.setInvalidated(false);
        resetToken.setFailedAttempts(0);
        resetToken.setRequestIp(safeIp);
        tokenRepository.save(resetToken);

        String resetUrl = buildResetLink(rawToken);
        sendResetEmail(user.getEmail(), user.getFullName(), resetUrl);

        return GENERIC_REQUEST_MESSAGE;
    }

    @Transactional(readOnly = true)
    public void validateResetToken(String rawToken, String clientIp) {
        String safeIp = normalizeIp(clientIp);
        if (isRateLimitExceeded(invalidAttemptIpLimiter, safeIp, MAX_INVALID_TOKEN_CHECKS_PER_IP, false)) {
            throw new IllegalArgumentException("Too many invalid reset attempts. Please try again later.");
        }

        if (rawToken == null || rawToken.isBlank()) {
            recordAttempt(invalidAttemptIpLimiter, safeIp);
            throw new IllegalArgumentException("Reset link is invalid or expired.");
        }

        String tokenHash = sha256Hex(rawToken.trim());
        Optional<PasswordResetToken> tokenOpt = tokenRepository.findByTokenHash(tokenHash);
        if (tokenOpt.isEmpty()) {
            recordAttempt(invalidAttemptIpLimiter, safeIp);
            throw new IllegalArgumentException("Reset link is invalid or expired.");
        }

        PasswordResetToken token = tokenOpt.get();
        if (!isTokenUsable(token) || !isEligibleForPasswordReset(token.getUser())) {
            recordAttempt(invalidAttemptIpLimiter, safeIp);
            throw new IllegalArgumentException("Reset link is invalid or expired.");
        }
    }

    @Transactional
    public void confirmPasswordReset(String rawToken, String newPassword, String confirmPassword, String clientIp) {
        String safeIp = normalizeIp(clientIp);
        if (isRateLimitExceeded(invalidAttemptIpLimiter, safeIp, MAX_INVALID_TOKEN_CHECKS_PER_IP, false)) {
            throw new IllegalArgumentException("Too many invalid reset attempts. Please try again later.");
        }

        validatePasswordPolicy(newPassword, confirmPassword);

        if (rawToken == null || rawToken.isBlank()) {
            recordAttempt(invalidAttemptIpLimiter, safeIp);
            throw new IllegalArgumentException("Reset link is invalid or expired.");
        }

        String tokenHash = sha256Hex(rawToken.trim());
        Optional<PasswordResetToken> tokenOpt = tokenRepository.findByTokenHash(tokenHash);
        if (tokenOpt.isEmpty()) {
            recordAttempt(invalidAttemptIpLimiter, safeIp);
            throw new IllegalArgumentException("Reset link is invalid or expired.");
        }

        PasswordResetToken token = tokenOpt.get();
        if (!isTokenUsable(token)) {
            int attempts = (token.getFailedAttempts() == null ? 0 : token.getFailedAttempts()) + 1;
            token.setFailedAttempts(attempts);
            if (attempts >= MAX_FAILED_TOKEN_ATTEMPTS) {
                token.setInvalidated(true);
            }
            tokenRepository.save(token);
            recordAttempt(invalidAttemptIpLimiter, safeIp);
            throw new IllegalArgumentException("Reset link is invalid or expired.");
        }

        User user = token.getUser();
        if (!isEligibleForPasswordReset(user)) {
            token.setInvalidated(true);
            tokenRepository.save(token);
            throw new IllegalArgumentException("This account is not eligible for self-service password reset.");
        }

        // Atomic single-use consumption prevents concurrent double-spend of the same reset token
        LocalDateTime now = LocalDateTime.now();
        int consumed = tokenRepository.consumeTokenAtomically(tokenHash, now, MAX_FAILED_TOKEN_ATTEMPTS);
        if (consumed == 0) {
            recordAttempt(invalidAttemptIpLimiter, safeIp);
            throw new IllegalArgumentException("Reset link is invalid or expired.");
        }

        user.setPasswordHash(passwordEncoder.encode(newPassword));
        user.setTokenVersion((user.getTokenVersion() == null ? 0L : user.getTokenVersion()) + 1L);
        user.setPasswordChangedAt(Instant.now());
        userRepository.save(user);

        token.setUsedAt(now);
        token.setInvalidated(true);

        sendPasswordChangedConfirmationEmail(user.getEmail(), user.getFullName());
    }

    private boolean isEligibleForPasswordReset(User user) {
        if (user == null) return false;
        if (user.getAccountStatus() != AccountStatus.ACTIVE) return false;
        // Only CITIZEN local accounts support self-service password reset; OFFICIAL/ADMIN are Admin-managed
        if (user.getRole() != Role.CITIZEN) return false;
        // Protect passwordless / OAuth-only accounts
        return user.getPasswordHash() != null && !user.getPasswordHash().isBlank();
    }

    private boolean isTokenUsable(PasswordResetToken token) {
        if (token == null) return false;
        if (Boolean.TRUE.equals(token.getInvalidated())) return false;
        if (token.getUsedAt() != null) return false;
        if (token.getFailedAttempts() != null && token.getFailedAttempts() >= MAX_FAILED_TOKEN_ATTEMPTS) return false;
        return token.getExpiresAt() != null && token.getExpiresAt().isAfter(LocalDateTime.now());
    }

    private void validatePasswordPolicy(String newPassword, String confirmPassword) {
        if (newPassword == null || newPassword.isBlank()) {
            throw new IllegalArgumentException("New password cannot be blank or whitespace only.");
        }
        if (newPassword.length() < 8 || newPassword.length() > 100) {
            throw new IllegalArgumentException("Password must be between 8 and 100 characters.");
        }
        if (!newPassword.equals(confirmPassword)) {
            throw new IllegalArgumentException("New password and confirmation password do not match.");
        }
    }

    private String generateSecureToken() {
        byte[] bytes = new byte[32];
        secureRandom.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public static String sha256Hex(String value) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 algorithm unavailable", e);
        }
    }

    private String buildResetLink(String rawToken) {
        String base = (appBaseUrl == null || appBaseUrl.isBlank())
                ? "http://localhost:8080"
                : appBaseUrl.trim().replaceAll("/+$", "");
        return base + "/reset-password?token=" + rawToken;
    }

    private void sendResetEmail(String toEmail, String fullName, String resetUrl) {
        JavaMailSender sender = mailSenderProvider.getIfAvailable();
        if (sender == null || mailHost == null || mailHost.isBlank()) {
            log.warn("SMTP mail host is not configured; skipping password reset email dispatch.");
            return;
        }
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(mailFrom);
            message.setTo(toEmail);
            message.setSubject("CivicPulse - Password Reset Verification Link");
            message.setText(
                    "Hello " + (fullName != null ? fullName : "Citizen") + ",\n\n"
                    + "We received a request to reset your CivicPulse password.\n"
                    + "Open the secure verification link below within " + TOKEN_EXPIRY_MINUTES + " minutes:\n\n"
                    + resetUrl + "\n\n"
                    + "If you did not request this change, you can safely ignore this email."
            );
            sender.send(message);
        } catch (Exception ex) {
            log.error("Failed to send password reset email: {}", ex.getMessage());
        }
    }

    private void sendPasswordChangedConfirmationEmail(String toEmail, String fullName) {
        JavaMailSender sender = mailSenderProvider.getIfAvailable();
        if (sender == null || mailHost == null || mailHost.isBlank()) {
            return;
        }
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(mailFrom);
            message.setTo(toEmail);
            message.setSubject("CivicPulse - Your Password Was Changed");
            message.setText(
                    "Hello " + (fullName != null ? fullName : "Citizen") + ",\n\n"
                    + "Your CivicPulse account password was successfully changed.\n"
                    + "If you did not perform this change, please contact CivicPulse support immediately."
            );
            sender.send(message);
        } catch (Exception ex) {
            log.error("Failed to send password changed confirmation email: {}", ex.getMessage());
        }
    }

    private void checkRateLimit(ConcurrentHashMap<String, Deque<Instant>> store, String key, int maxRequests, String message) {
        if (isRateLimitExceeded(store, key, maxRequests, true)) {
            throw new IllegalArgumentException(message);
        }
    }

    private boolean isRateLimitExceeded(ConcurrentHashMap<String, Deque<Instant>> store, String key, int maxRequests, boolean record) {
        if (key == null || key.isBlank()) return false;
        Instant now = Instant.now();
        Instant cutoff = now.minusSeconds(RATE_LIMIT_WINDOW_SECONDS);
        Deque<Instant> timestamps = store.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (timestamps) {
            while (!timestamps.isEmpty() && timestamps.peekFirst().isBefore(cutoff)) {
                timestamps.pollFirst();
            }
            if (timestamps.size() >= maxRequests) {
                return true;
            }
            if (record) {
                timestamps.addLast(now);
            }
            return false;
        }
    }

    private void recordAttempt(ConcurrentHashMap<String, Deque<Instant>> store, String key) {
        if (key == null || key.isBlank()) return;
        Instant now = Instant.now();
        Instant cutoff = now.minusSeconds(RATE_LIMIT_WINDOW_SECONDS);
        Deque<Instant> timestamps = store.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (timestamps) {
            while (!timestamps.isEmpty() && timestamps.peekFirst().isBefore(cutoff)) {
                timestamps.pollFirst();
            }
            timestamps.addLast(now);
        }
    }

    private String normalizeIp(String clientIp) {
        if (clientIp == null || clientIp.isBlank()) return "unknown";
        return clientIp.trim();
    }
}
