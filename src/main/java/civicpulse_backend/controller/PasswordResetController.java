package civicpulse_backend.controller;

import civicpulse_backend.dto.auth.PasswordResetConfirmDto;
import civicpulse_backend.dto.auth.PasswordResetRequestDto;
import civicpulse_backend.service.PasswordResetService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/auth/password-reset")
public class PasswordResetController {

    private final PasswordResetService passwordResetService;

    public PasswordResetController(PasswordResetService passwordResetService) {
        this.passwordResetService = passwordResetService;
    }

    @PostMapping("/request")
    public ResponseEntity<Map<String, String>> requestReset(
            @Valid @RequestBody PasswordResetRequestDto request,
            HttpServletRequest httpRequest) {
        String message = passwordResetService.requestPasswordReset(request.getEmail(), extractClientIp(httpRequest));
        return ResponseEntity.ok(Map.of("message", message));
    }

    @GetMapping("/validate")
    public ResponseEntity<Map<String, Object>> validateToken(
            @RequestParam("token") String token,
            HttpServletRequest httpRequest) {
        passwordResetService.validateResetToken(token, extractClientIp(httpRequest));
        return ResponseEntity.ok(Map.of("valid", true));
    }

    @PostMapping("/confirm")
    public ResponseEntity<Map<String, String>> confirmReset(
            @Valid @RequestBody PasswordResetConfirmDto request,
            HttpServletRequest httpRequest) {
        passwordResetService.confirmPasswordReset(
                request.getToken(),
                request.getNewPassword(),
                request.getConfirmPassword(),
                extractClientIp(httpRequest)
        );
        return ResponseEntity.ok(Map.of("message", "Password updated successfully. You can now sign in with your new password."));
    }

    private String extractClientIp(HttpServletRequest request) {
        // Relies on Spring's server.forward-headers-strategy=framework rather than raw spoofable headers
        return request.getRemoteAddr();
    }
}
