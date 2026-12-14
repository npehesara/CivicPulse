package civicpulse_backend.service;

import civicpulse_backend.dto.auth.AuthResponse;
import civicpulse_backend.dto.auth.PendingRegistrationRequest;
import civicpulse_backend.dto.auth.RegisterRequest;
import civicpulse_backend.exception.DuplicateEmailException;
import civicpulse_backend.exception.ResourceNotFoundException;
import civicpulse_backend.repository.TerritoryRepository;
import civicpulse_backend.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Service
public class PendingRegistrationService {

    public static final long TICKET_TTL_SECONDS = 10 * 60L;
    public static final int MAX_FAILED_ATTEMPTS = 5;
    public static final int MAX_PENDING_ENTRIES = 200;
    public static final int MAX_PENDING_PER_EMAIL = 3;
    public static final long MAX_TOTAL_BUFFERED_IMAGE_BYTES = 50L * 1024 * 1024;
    private static final long MAX_PROFILE_IMAGE_BYTES = 5L * 1024 * 1024;
    private static final Set<String> ALLOWED_IMAGE_TYPES = Set.of(
            "image/jpeg", "image/jpg", "image/png", "image/webp"
    );

    private static final class PendingEntry {
        final String fullName;
        final String normalizedEmail;
        final String phoneNumber;
        final Long territoryId;
        final Double homeLatitude;
        final Double homeLongitude;
        final byte[] profileImageBytes;
        final String profileImageFilename;
        final String profileImageContentType;
        final Instant expiresAt;
        final AtomicInteger failedAttempts = new AtomicInteger(0);
        volatile boolean consumed = false;

        PendingEntry(
                String fullName,
                String normalizedEmail,
                String phoneNumber,
                Long territoryId,
                Double homeLatitude,
                Double homeLongitude,
                byte[] profileImageBytes,
                String profileImageFilename,
                String profileImageContentType,
                Instant expiresAt) {
            this.fullName = fullName;
            this.normalizedEmail = normalizedEmail;
            this.phoneNumber = phoneNumber;
            this.territoryId = territoryId;
            this.homeLatitude = homeLatitude;
            this.homeLongitude = homeLongitude;
            this.profileImageBytes = profileImageBytes;
            this.profileImageFilename = profileImageFilename;
            this.profileImageContentType = profileImageContentType;
            this.expiresAt = expiresAt;
        }
    }

    private final UserRepository userRepository;
    private final TerritoryRepository territoryRepository;
    private final AuthService authService;
    private final SecureRandom secureRandom = new SecureRandom();
    private final ConcurrentHashMap<String, PendingEntry> pendingEntries = new ConcurrentHashMap<>();
    private final Set<String> inFlightEmails = ConcurrentHashMap.newKeySet();

    public PendingRegistrationService(
            UserRepository userRepository,
            TerritoryRepository territoryRepository,
            AuthService authService) {
        this.userRepository = userRepository;
        this.territoryRepository = territoryRepository;
        this.authService = authService;
    }

    public String createPendingRegistration(PendingRegistrationRequest request, MultipartFile profileImage) {
        purgeExpired();

        String normalizedEmail = request.getEmail().trim().toLowerCase();
        if (userRepository.existsByEmail(normalizedEmail)) {
            throw new DuplicateEmailException("Email is already registered: " + normalizedEmail);
        }

        Long territoryId = request.getTerritoryId();
        if (territoryId == null) {
            throw new IllegalArgumentException("Territory or home location is required for registration");
        }
        if (!territoryRepository.existsById(territoryId)) {
            throw new ResourceNotFoundException("Territory not found with id: " + territoryId);
        }

        byte[] imageBytes = null;
        String imageFilename = null;
        String imageContentType = null;
        if (profileImage != null && !profileImage.isEmpty()) {
            if (profileImage.getSize() > MAX_PROFILE_IMAGE_BYTES) {
                throw new IllegalArgumentException("Profile image must not exceed 5 MB");
            }
            try {
                imageBytes = profileImage.getBytes();
                String detectedMime = CloudinaryService.detectImageMimeTypeFromMagicBytes(imageBytes);
                if (detectedMime == null) {
                    throw new IllegalArgumentException("Profile image must be JPEG, PNG, or WebP");
                }
                String contentType = profileImage.getContentType();
                String normalizedCt = contentType != null ? contentType.toLowerCase().trim() : "";
                boolean isAllowedOrOctetStream = normalizedCt.isEmpty()
                        || "application/octet-stream".equals(normalizedCt)
                        || "binary/octet-stream".equals(normalizedCt)
                        || ALLOWED_IMAGE_TYPES.contains(normalizedCt);
                if (!isAllowedOrOctetStream) {
                    throw new IllegalArgumentException("Profile image must be JPEG, PNG, or WebP");
                }
                imageFilename = profileImage.getOriginalFilename();
                imageContentType = detectedMime;
            } catch (IOException ex) {
                throw new IllegalArgumentException("Unable to read uploaded profile image");
            }
        }

        if (pendingEntries.size() >= MAX_PENDING_ENTRIES) {
            throw new IllegalArgumentException("Too many pending registrations in progress. Please try again shortly.");
        }

        long activeForEmail = pendingEntries.values().stream()
                .filter(e -> !e.consumed && e.normalizedEmail.equals(normalizedEmail))
                .count();
        if (activeForEmail >= MAX_PENDING_PER_EMAIL) {
            throw new IllegalArgumentException("Too many pending registration attempts for this email. Please wait a few minutes.");
        }

        if (imageBytes != null) {
            long totalImageBytes = pendingEntries.values().stream()
                    .filter(e -> !e.consumed && e.profileImageBytes != null)
                    .mapToLong(e -> e.profileImageBytes.length)
                    .sum();
            if (totalImageBytes + imageBytes.length > MAX_TOTAL_BUFFERED_IMAGE_BYTES) {
                throw new IllegalArgumentException("Server registration image buffer is full. Please try again shortly.");
            }
        }

        byte[] ticketBytes = new byte[32];
        secureRandom.nextBytes(ticketBytes);
        String rawTicket = Base64.getUrlEncoder().withoutPadding().encodeToString(ticketBytes);
        String hash = sha256Hex(rawTicket);

        PendingEntry entry = new PendingEntry(
                request.getFullName().trim(),
                normalizedEmail,
                request.getPhoneNumber() != null && !request.getPhoneNumber().isBlank()
                        ? request.getPhoneNumber().trim() : null,
                territoryId,
                request.getHomeLatitude(),
                request.getHomeLongitude(),
                imageBytes,
                imageFilename,
                imageContentType,
                Instant.now().plusSeconds(TICKET_TTL_SECONDS)
        );
        pendingEntries.put(hash, entry);
        return rawTicket;
    }

    public boolean isTicketValid(String rawTicket) {
        purgeExpired();
        if (rawTicket == null || rawTicket.isBlank()) return false;
        String hash = sha256Hex(rawTicket.trim());
        PendingEntry entry = pendingEntries.get(hash);
        if (entry == null) return false;
        if (entry.consumed || entry.expiresAt.isBefore(Instant.now())
                || entry.failedAttempts.get() >= MAX_FAILED_ATTEMPTS) {
            pendingEntries.remove(hash, entry);
            return false;
        }
        return true;
    }

    public AuthResponse completeRegistration(String rawTicket, String password, String confirmPassword) {
        purgeExpired();
        if (rawTicket == null || rawTicket.isBlank()) {
            throw new IllegalArgumentException("Registration session is invalid or has expired. Please restart registration in the app.");
        }
        String hash = sha256Hex(rawTicket.trim());
        PendingEntry entry = pendingEntries.get(hash);
        if (entry == null) {
            throw new IllegalArgumentException("Registration session is invalid or has expired. Please restart registration in the app.");
        }

        synchronized (entry) {
            if (entry.consumed || entry.expiresAt.isBefore(Instant.now())
                    || entry.failedAttempts.get() >= MAX_FAILED_ATTEMPTS) {
                pendingEntries.remove(hash, entry);
                throw new IllegalArgumentException("Registration session is invalid or has expired. Please restart registration in the app.");
            }

            try {
                validatePassword(password, confirmPassword);
            } catch (RuntimeException ex) {
                int attempts = entry.failedAttempts.incrementAndGet();
                if (attempts >= MAX_FAILED_ATTEMPTS) {
                    entry.consumed = true;
                    pendingEntries.remove(hash, entry);
                }
                throw ex;
            }

            if (!inFlightEmails.add(entry.normalizedEmail)) {
                throw new DuplicateEmailException("Registration is already in progress for: " + entry.normalizedEmail);
            }

            try {
                if (userRepository.existsByEmail(entry.normalizedEmail)) {
                    entry.consumed = true;
                    pendingEntries.remove(hash, entry);
                    throw new DuplicateEmailException("Email is already registered: " + entry.normalizedEmail);
                }

                RegisterRequest registerRequest = new RegisterRequest(
                        entry.fullName,
                        entry.normalizedEmail,
                        password,
                        entry.phoneNumber,
                        entry.territoryId,
                        entry.homeLatitude,
                        entry.homeLongitude
                );

                MultipartFile imageFile = entry.profileImageBytes != null
                        ? new InMemoryMultipartFile("profileImage", entry.profileImageFilename, entry.profileImageContentType, entry.profileImageBytes)
                        : null;

                AuthResponse response = authService.register(registerRequest, imageFile);
                entry.consumed = true;
                pendingEntries.remove(hash, entry);
                return response;
            } finally {
                inFlightEmails.remove(entry.normalizedEmail);
            }
        }
    }

    private void validatePassword(String password, String confirmPassword) {
        if (password == null || password.isBlank()) {
            throw new IllegalArgumentException("Password cannot be blank or whitespace only");
        }
        if (password.length() < 8 || password.length() > 100) {
            throw new IllegalArgumentException("Password must be between 8 and 100 characters");
        }
        if (confirmPassword == null || !password.equals(confirmPassword)) {
            throw new IllegalArgumentException("Password and confirm password do not match");
        }
    }

    private void purgeExpired() {
        Instant now = Instant.now();
        pendingEntries.entrySet().removeIf(e -> e.getValue().expiresAt.isBefore(now));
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

    private static final class InMemoryMultipartFile implements MultipartFile {
        private final String name;
        private final String originalFilename;
        private final String contentType;
        private final byte[] content;

        InMemoryMultipartFile(String name, String originalFilename, String contentType, byte[] content) {
            this.name = name;
            this.originalFilename = originalFilename;
            this.contentType = contentType;
            this.content = content;
        }

        @Override public String getName() { return name; }
        @Override public String getOriginalFilename() { return originalFilename; }
        @Override public String getContentType() { return contentType; }
        @Override public boolean isEmpty() { return content.length == 0; }
        @Override public long getSize() { return content.length; }
        @Override public byte[] getBytes() { return content; }
        @Override public InputStream getInputStream() { return new ByteArrayInputStream(content); }
        @Override public void transferTo(File dest) throws IOException { Files.write(dest.toPath(), content); }
    }
}
