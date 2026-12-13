package civicpulse_backend.service;

import civicpulse_backend.config.JwtProperties;
import civicpulse_backend.entity.AccountStatus;
import civicpulse_backend.entity.PasswordResetToken;
import civicpulse_backend.entity.Role;
import civicpulse_backend.entity.User;
import civicpulse_backend.repository.PasswordResetTokenRepository;
import civicpulse_backend.repository.UserRepository;
import civicpulse_backend.security.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDateTime;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PasswordResetServiceTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private PasswordResetTokenRepository tokenRepository;
    @Mock
    private ObjectProvider<JavaMailSender> mailSenderProvider;
    @Mock
    private JavaMailSender mailSender;

    private PasswordEncoder passwordEncoder;
    private PasswordResetService passwordResetService;
    private User citizen;

    @BeforeEach
    void setUp() {
        passwordEncoder = new BCryptPasswordEncoder();
        passwordResetService = new PasswordResetService(
                userRepository, tokenRepository, passwordEncoder, mailSenderProvider);
        ReflectionTestUtils.setField(passwordResetService, "appBaseUrl", "https://civicpulse.example.com");
        ReflectionTestUtils.setField(passwordResetService, "mailHost", "smtp.example.com");
        ReflectionTestUtils.setField(passwordResetService, "mailFrom", "no-reply@civicpulse.app");

        citizen = new User("Citizen One", "citizen@example.com", passwordEncoder.encode("OldPassword123"),
                "0771234567", Role.CITIZEN, AccountStatus.ACTIVE);
        citizen.setUserId(1L);
    }

    @Test
    void shouldCreateTokenHashAndResetPasswordWithValidToken() {
        when(userRepository.findByEmail("citizen@example.com")).thenReturn(Optional.of(citizen));
        when(mailSenderProvider.getIfAvailable()).thenReturn(mailSender);

        String message = passwordResetService.requestPasswordReset("citizen@example.com", "10.0.0.1");
        assertEquals(PasswordResetService.GENERIC_REQUEST_MESSAGE, message);

        verify(tokenRepository).invalidateActiveTokensForUser(1L);
        ArgumentCaptor<PasswordResetToken> tokenCaptor = ArgumentCaptor.forClass(PasswordResetToken.class);
        verify(tokenRepository).save(tokenCaptor.capture());

        PasswordResetToken savedToken = tokenCaptor.getValue();
        assertNotNull(savedToken.getTokenHash());
        assertEquals(64, savedToken.getTokenHash().length());

        ArgumentCaptor<SimpleMailMessage> mailCaptor = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(mailCaptor.capture());
        String body = mailCaptor.getValue().getText();
        assertNotNull(body);
        String marker = "https://civicpulse.example.com/reset-password?token=";
        int idx = body.indexOf(marker);
        assertTrue(idx >= 0);
        String rawToken = body.substring(idx + marker.length()).split("\\s+")[0];

        // Ensure DB stores hash, not raw token
        assertNotEquals(rawToken, savedToken.getTokenHash());
        assertEquals(PasswordResetService.sha256Hex(rawToken), savedToken.getTokenHash());

        when(tokenRepository.findByTokenHash(savedToken.getTokenHash())).thenReturn(Optional.of(savedToken));
        when(tokenRepository.consumeTokenAtomically(eq(savedToken.getTokenHash()), any(LocalDateTime.class),
                eq(PasswordResetService.MAX_FAILED_TOKEN_ATTEMPTS))).thenReturn(1);

        // Issue a JWT before password reset
        JwtProperties jwtProps = new JwtProperties();
        jwtProps.setSecret("404E635266556A586E3272357538782F413F4428472B4B6250645367566B5970");
        jwtProps.setExpiration(3600000L);
        JwtService jwtService = new JwtService(jwtProps);
        String oldJwt = jwtService.generateToken(citizen);
        UserDetails userDetails = org.springframework.security.core.userdetails.User
                .withUsername(citizen.getEmail())
                .password(citizen.getPasswordHash())
                .roles("CITIZEN")
                .build();
        assertTrue(jwtService.isTokenValid(oldJwt, userDetails, citizen.getTokenVersion()));

        passwordResetService.validateResetToken(rawToken, "10.0.0.1");
        passwordResetService.confirmPasswordReset(rawToken, "NewStrongPass99", "NewStrongPass99", "10.0.0.1");

        assertTrue(passwordEncoder.matches("NewStrongPass99", citizen.getPasswordHash()));
        assertEquals(1L, citizen.getTokenVersion());
        assertNotNull(citizen.getPasswordChangedAt());
        assertNotNull(savedToken.getUsedAt());
        assertTrue(savedToken.getInvalidated());

        // Old JWT issued prior to password reset must now be rejected
        assertFalse(jwtService.isTokenValid(oldJwt, userDetails, citizen.getTokenVersion()));

        // Fresh JWT issued after password reset must be accepted
        String newJwt = jwtService.generateToken(citizen);
        assertTrue(jwtService.isTokenValid(newJwt, userDetails, citizen.getTokenVersion()));

        // Reusing the same token must fail
        assertThrows(IllegalArgumentException.class,
                () -> passwordResetService.confirmPasswordReset(rawToken, "AnotherPass99", "AnotherPass99", "10.0.0.1"));
    }

    @Test
    void shouldRejectConcurrentSecondConsumptionWhenAtomicUpdateReturnsZero() {
        PasswordResetToken activeToken = new PasswordResetToken();
        activeToken.setUser(citizen);
        activeToken.setTokenHash(PasswordResetService.sha256Hex("race-token"));
        activeToken.setExpiresAt(LocalDateTime.now().plusMinutes(10));
        activeToken.setInvalidated(false);
        activeToken.setFailedAttempts(0);

        when(tokenRepository.findByTokenHash(activeToken.getTokenHash())).thenReturn(Optional.of(activeToken));
        when(tokenRepository.consumeTokenAtomically(eq(activeToken.getTokenHash()), any(LocalDateTime.class),
                eq(PasswordResetService.MAX_FAILED_TOKEN_ATTEMPTS))).thenReturn(0);

        assertThrows(IllegalArgumentException.class,
                () -> passwordResetService.confirmPasswordReset("race-token", "NewStrongPass99", "NewStrongPass99", "10.0.0.8"));
        verify(userRepository, never()).save(any());
    }

    @Test
    void shouldRejectExpiredAndInvalidTokens() {
        PasswordResetToken expired = new PasswordResetToken();
        expired.setUser(citizen);
        expired.setTokenHash(PasswordResetService.sha256Hex("expired-raw"));
        expired.setExpiresAt(LocalDateTime.now().minusMinutes(1));

        when(tokenRepository.findByTokenHash(expired.getTokenHash())).thenReturn(Optional.of(expired));
        when(tokenRepository.findByTokenHash(PasswordResetService.sha256Hex("unknown-raw"))).thenReturn(Optional.empty());

        assertThrows(IllegalArgumentException.class,
                () -> passwordResetService.validateResetToken("expired-raw", "10.0.0.2"));
        assertThrows(IllegalArgumentException.class,
                () -> passwordResetService.validateResetToken("unknown-raw", "10.0.0.2"));
    }

    @Test
    void shouldProtectDepartmentOfficialAdminAndPasswordlessAccounts() {
        User official = new User("Works Dept", "works@civicpulse.gov", passwordEncoder.encode("DeptPass123"),
                null, Role.OFFICIAL, AccountStatus.ACTIVE);
        official.setUserId(2L);

        User admin = new User("Admin", "admin@civicpulse.gov", passwordEncoder.encode("AdminPass123"),
                null, Role.ADMIN, AccountStatus.ACTIVE);
        admin.setUserId(3L);

        User googleOnly = new User("Google User", "google@example.com", "", null, Role.CITIZEN, AccountStatus.ACTIVE);
        googleOnly.setUserId(4L);

        when(userRepository.findByEmail("works@civicpulse.gov")).thenReturn(Optional.of(official));
        when(userRepository.findByEmail("admin@civicpulse.gov")).thenReturn(Optional.of(admin));
        when(userRepository.findByEmail("google@example.com")).thenReturn(Optional.of(googleOnly));
        when(userRepository.findByEmail("missing@example.com")).thenReturn(Optional.empty());

        assertEquals(PasswordResetService.GENERIC_REQUEST_MESSAGE,
                passwordResetService.requestPasswordReset("works@civicpulse.gov", "10.0.0.3"));
        assertEquals(PasswordResetService.GENERIC_REQUEST_MESSAGE,
                passwordResetService.requestPasswordReset("admin@civicpulse.gov", "10.0.0.4"));
        assertEquals(PasswordResetService.GENERIC_REQUEST_MESSAGE,
                passwordResetService.requestPasswordReset("google@example.com", "10.0.0.5"));
        assertEquals(PasswordResetService.GENERIC_REQUEST_MESSAGE,
                passwordResetService.requestPasswordReset("missing@example.com", "10.0.0.6"));

        verify(tokenRepository, never()).save(any());
        verify(mailSender, never()).send(any(SimpleMailMessage.class));
    }

    @Test
    void shouldEnforceRateLimitByEmail() {
        when(userRepository.findByEmail("ratelimit@example.com")).thenReturn(Optional.empty());

        for (int i = 0; i < PasswordResetService.MAX_REQUESTS_PER_EMAIL; i++) {
            passwordResetService.requestPasswordReset("ratelimit@example.com", "10.0.1." + i);
        }

        assertThrows(IllegalArgumentException.class,
                () -> passwordResetService.requestPasswordReset("ratelimit@example.com", "10.0.1.99"));
    }

    @Test
    void shouldRejectWhitespaceOnlyPassword() {
        assertThrows(IllegalArgumentException.class,
                () -> passwordResetService.confirmPasswordReset("some-token", "        ", "        ", "10.0.0.7"));
    }
}
