package civicpulse_backend.controller;

import civicpulse_backend.dto.department.DepartmentRequest;
import civicpulse_backend.dto.department.DepartmentResponse;
import civicpulse_backend.exception.GlobalExceptionHandler;
import civicpulse_backend.service.DepartmentPasswordLaunchService;
import civicpulse_backend.service.DepartmentService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.test.context.web.WebAppConfiguration;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringJUnitConfig(classes = DepartmentControllerSecurityTest.TestConfig.class)
@WebAppConfiguration
class DepartmentControllerSecurityTest {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private DepartmentService departmentService;

    @Autowired
    private DepartmentPasswordLaunchService passwordLaunchService;

    private MockMvc mockMvc;
    private ObjectMapper objectMapper;

    @BeforeEach
    void setUp() {
        reset(departmentService, passwordLaunchService);
        objectMapper = new ObjectMapper();
        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(springSecurity())
                .build();
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    void adminCanCreateDepartmentWithoutPasswordAndLaunchPasswordSetup() throws Exception {
        DepartmentResponse created = new DepartmentResponse();
        created.setDepartmentId(5L);
        created.setDepartmentName("Water Supply");
        when(departmentService.createDepartment(any(DepartmentRequest.class))).thenReturn(created);
        when(passwordLaunchService.createAdminLaunchTicket(5L)).thenReturn("admin-ticket-1");

        mockMvc.perform(post("/api/departments")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new DepartmentRequest("Water Supply", "Water dept", "0112345678", "water@civicpulse.lk", 1L))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.departmentId").value(5));

        mockMvc.perform(post("/api/departments/5/password-launch"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.launchUrl").value(containsString("/account/department-password?ticket=admin-ticket-1")));
    }

    @Test
    void unauthenticatedCannotLaunchAdminDepartmentPassword() throws Exception {
        mockMvc.perform(post("/api/departments/5/password-launch"))
                .andExpect(status().isForbidden());
        verifyNoInteractions(passwordLaunchService);
    }

    @Test
    @WithMockUser(roles = "CITIZEN")
    void citizenCannotLaunchAdminDepartmentPassword() throws Exception {
        mockMvc.perform(post("/api/departments/5/password-launch"))
                .andExpect(status().isForbidden());
        verifyNoInteractions(passwordLaunchService);
    }

    @Test
    @WithMockUser(roles = "OFFICIAL")
    void officialCannotLaunchAdminDepartmentPassword() throws Exception {
        mockMvc.perform(post("/api/departments/5/password-launch"))
                .andExpect(status().isForbidden());
        verifyNoInteractions(passwordLaunchService);
    }

    @Test
    @WithMockUser(roles = "OFFICIAL")
    void officialCanLaunchOwnDepartmentChangePasswordPage() throws Exception {
        when(passwordLaunchService.createDepartmentSelfChangeTicket()).thenReturn("self-ticket-1");

        mockMvc.perform(post("/api/departments/me/change-password-launch"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.launchUrl").value(containsString("/account/department-change-password?ticket=self-ticket-1")));
    }

    @Test
    @WithMockUser(roles = "CITIZEN")
    void citizenCannotLaunchDepartmentSelfChangePassword() throws Exception {
        mockMvc.perform(post("/api/departments/me/change-password-launch"))
                .andExpect(status().isForbidden());
        verifyNoInteractions(passwordLaunchService);
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    void adminCannotLaunchDepartmentSelfChangePassword() throws Exception {
        mockMvc.perform(post("/api/departments/me/change-password-launch"))
                .andExpect(status().isForbidden());
        verifyNoInteractions(passwordLaunchService);
    }

    @Configuration
    @EnableWebMvc
    @EnableWebSecurity
    @EnableMethodSecurity
    static class TestConfig {
        @Bean
        DepartmentService departmentService() {
            return mock(DepartmentService.class);
        }

        @Bean
        DepartmentPasswordLaunchService departmentPasswordLaunchService() {
            return mock(DepartmentPasswordLaunchService.class);
        }

        @Bean
        DepartmentController departmentController(
                DepartmentService departmentService,
                DepartmentPasswordLaunchService passwordLaunchService) {
            return new DepartmentController(departmentService, passwordLaunchService);
        }

        @Bean
        GlobalExceptionHandler globalExceptionHandler() {
            return new GlobalExceptionHandler();
        }

        @Bean
        SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
            return http
                    .csrf(AbstractHttpConfigurer::disable)
                    .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
                    .build();
        }
    }
}
