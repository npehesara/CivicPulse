package civicpulse_backend.controller;

import civicpulse_backend.dto.auth.AuthResponse;
import civicpulse_backend.dto.auth.UserResponse;
import civicpulse_backend.entity.AccountStatus;
import civicpulse_backend.entity.Role;
import civicpulse_backend.exception.GlobalExceptionHandler;
import civicpulse_backend.service.PendingRegistrationService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.LocalDateTime;
import java.util.Map;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ExtendWith(MockitoExtension.class)
class RegistrationPasswordViewControllerTest {

    private MockMvc mockMvc;
    private ObjectMapper objectMapper;

    @Mock
    private PendingRegistrationService pendingRegistrationService;

    @InjectMocks
    private RegistrationPasswordViewController controller;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    void shouldServeRegistrationPasswordPageWithNoStoreAndNoReferrerHeaders() throws Exception {
        when(pendingRegistrationService.isTicketValid("valid-ticket")).thenReturn(true);

        mockMvc.perform(get("/account/register-password").param("ticket", "valid-ticket"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(header().string("Referrer-Policy", "no-referrer"))
                .andExpect(content().string(containsString("CivicPulse")));
    }

    @Test
    void shouldCompleteRegistrationAndReturnDeepLink() throws Exception {
        UserResponse user = new UserResponse(1L, "Jane", "jane@example.com", "0771234567",
                null, Role.CITIZEN, AccountStatus.ACTIVE, 7L, "Galle", LocalDateTime.now());
        when(pendingRegistrationService.completeRegistration("valid-ticket", "Password123!", "Password123!"))
                .thenReturn(new AuthResponse("jwt-123", "User registered successfully", user));

        mockMvc.perform(post("/account/register-password/submit")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticket", "valid-ticket",
                                "password", "Password123!",
                                "confirmPassword", "Password123!"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.deepLink").value("civicpulse://registration-complete"));
    }

    @Test
    void shouldReturn400WhenTicketOrPasswordInvalid() throws Exception {
        when(pendingRegistrationService.completeRegistration("bad-ticket", "Password123!", "Password123!"))
                .thenThrow(new IllegalArgumentException("Registration session is invalid or has expired."));

        mockMvc.perform(post("/account/register-password/submit")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticket", "bad-ticket",
                                "password", "Password123!",
                                "confirmPassword", "Password123!"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Registration session is invalid or has expired."));
    }
}
