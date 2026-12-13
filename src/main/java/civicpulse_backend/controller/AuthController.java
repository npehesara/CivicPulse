package civicpulse_backend.controller;

import civicpulse_backend.dto.auth.AuthResponse;
import civicpulse_backend.dto.auth.LoginRequest;
import civicpulse_backend.dto.auth.PendingRegistrationRequest;
import civicpulse_backend.dto.auth.RegisterRequest;
import civicpulse_backend.service.AuthService;
import civicpulse_backend.service.PendingRegistrationService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;
    private final PendingRegistrationService pendingRegistrationService;

    @Value("${civicpulse.app.base-url:}")
    private String configuredBaseUrl;

    public AuthController(
            AuthService authService,
            PendingRegistrationService pendingRegistrationService) {
        this.authService = authService;
        this.pendingRegistrationService = pendingRegistrationService;
    }

    @PostMapping(value = "/register", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<AuthResponse> register(
            @Valid @ModelAttribute RegisterRequest request,
            @RequestParam(value = "profileImage", required = false) MultipartFile profileImage) {
        AuthResponse response = authService.register(request, profileImage);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PostMapping(value = "/register/pending", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, String>> createPendingRegistration(
            @Valid @ModelAttribute PendingRegistrationRequest request,
            @RequestParam(value = "profileImage", required = false) MultipartFile profileImage) {
        String ticket = pendingRegistrationService.createPendingRegistration(request, profileImage);
        String baseUrl = (configuredBaseUrl != null && !configuredBaseUrl.isBlank())
                ? configuredBaseUrl.trim().replaceAll("/+$", "")
                : ServletUriComponentsBuilder.fromCurrentContextPath().build().toUriString();
        String launchUrl = baseUrl + "/account/register-password?ticket=" + ticket;
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("launchUrl", launchUrl));
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request) {
        AuthResponse response = authService.login(request);
        return ResponseEntity.ok(response);
    }
}
