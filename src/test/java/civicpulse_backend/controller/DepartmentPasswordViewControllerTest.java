package civicpulse_backend.controller;

import civicpulse_backend.exception.GlobalExceptionHandler;
import civicpulse_backend.exception.InvalidCredentialsException;
import civicpulse_backend.service.DepartmentPasswordLaunchService;
import civicpulse_backend.service.DepartmentPasswordLaunchService.TicketMode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.Map;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ExtendWith(MockitoExtension.class)
class DepartmentPasswordViewControllerTest {

    private MockMvc mockMvc;
    private ObjectMapper objectMapper;

    @Mock
    private DepartmentPasswordLaunchService launchService;

    @InjectMocks
    private DepartmentPasswordViewController controller;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    void shouldServeAdminDepartmentPasswordPageWithNoStoreAndNoReferrerHeaders() throws Exception {
        when(launchService.isTicketValid("admin-ticket", TicketMode.ADMIN_SETUP_OR_RESET)).thenReturn(true);

        mockMvc.perform(get("/account/department-password").param("ticket", "admin-ticket"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(header().string("Referrer-Policy", "no-referrer"))
                .andExpect(content().string(containsString("Set or reset department portal password")));
    }

    @Test
    void shouldSubmitAdminDepartmentPasswordSuccessfully() throws Exception {
        mockMvc.perform(post("/account/department-password/submit")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticket", "admin-ticket",
                                "newPassword", "DeptPass123!",
                                "confirmPassword", "DeptPass123!"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value(containsString("Department password saved securely")));

        verify(launchService).completeAdminPasswordSetupOrReset("admin-ticket", "DeptPass123!", "DeptPass123!");
    }

    @Test
    void shouldServeDepartmentSelfChangePageAndOmitRedirectWhenUnconfigured() throws Exception {
        when(launchService.isTicketValid("dept-ticket", TicketMode.DEPARTMENT_SELF_CHANGE)).thenReturn(true);

        mockMvc.perform(get("/account/department-change-password").param("ticket", "dept-ticket"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(header().string("Referrer-Policy", "no-referrer"))
                .andExpect(content().string(containsString("Change your department portal password")));

        mockMvc.perform(post("/account/department-change-password/submit")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticket", "dept-ticket",
                                "currentPassword", "OldPass123!",
                                "newPassword", "NewPass123!",
                                "confirmPassword", "NewPass123!"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.redirectUrl").doesNotExist());
    }

    @Test
    void shouldReturnTrustedConfiguredDepartmentRedirectUrlAndRejectUntrustedUrls() throws Exception {
        ReflectionTestUtils.setField(controller, "configuredDepartmentLoginUrl", "https://dept.civicpulse.lk/login");

        mockMvc.perform(post("/account/department-change-password/submit")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticket", "dept-ticket",
                                "currentPassword", "OldPass123!",
                                "newPassword", "NewPass123!",
                                "confirmPassword", "NewPass123!"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.redirectUrl").value("https://dept.civicpulse.lk/login"));

        ReflectionTestUtils.setField(controller, "configuredDepartmentLoginUrl", "http://evil.example.com/login");
        assertEquals("", controller.resolveTrustedDepartmentLoginUrl());

        ReflectionTestUtils.setField(controller, "configuredDepartmentLoginUrl", "javascript:alert(1)");
        assertEquals("", controller.resolveTrustedDepartmentLoginUrl());

        ReflectionTestUtils.setField(controller, "configuredDepartmentLoginUrl", "http://127.0.0.1:5174/login");
        assertEquals("http://127.0.0.1:5174/login", controller.resolveTrustedDepartmentLoginUrl());
    }

    @Test
    void shouldReturn401WhenCurrentPasswordIncorrectOnDepartmentSelfChange() throws Exception {
        doThrow(new InvalidCredentialsException("Current password is incorrect"))
                .when(launchService)
                .completeDepartmentSelfPasswordChange("dept-ticket", "Wrong!", "NewPass123!", "NewPass123!");

        mockMvc.perform(post("/account/department-change-password/submit")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ticket", "dept-ticket",
                                "currentPassword", "Wrong!",
                                "newPassword", "NewPass123!",
                                "confirmPassword", "NewPass123!"
                        ))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Current password is incorrect"));
    }
}
