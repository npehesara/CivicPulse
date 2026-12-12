package civicpulse_backend.controller;

import civicpulse_backend.dto.territory.TerritoryResponse;
import civicpulse_backend.exception.GlobalExceptionHandler;
import civicpulse_backend.service.TerritoryService;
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

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringJUnitConfig(classes = TerritoryControllerSecurityTest.TestConfig.class)
@WebAppConfiguration
class TerritoryControllerSecurityTest {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private TerritoryService territoryService;

    @BeforeEach
    void resetMocks() {
        reset(territoryService);
    }

    private MockMvc mockMvc() {
        return MockMvcBuilders.webAppContextSetup(context)
                .apply(springSecurity())
                .build();
    }

    @Test
    @WithMockUser(roles = "CITIZEN")
    void citizenCannotCreateTerritory() throws Exception {
        mockMvc().perform(post("/api/territories")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"territoryName\":\"Unawatuna\",\"territoryType\":\"CUSTOM\"}"))
                .andExpect(status().isForbidden());

        verify(territoryService, never()).createTerritory(any());
    }

    @Test
    @WithMockUser(roles = "OFFICIAL")
    void officialCannotUpdateOrDeleteTerritory() throws Exception {
        mockMvc().perform(put("/api/territories/1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"territoryName\":\"Unawatuna\",\"territoryType\":\"CUSTOM\"}"))
                .andExpect(status().isForbidden());

        mockMvc().perform(delete("/api/territories/1"))
                .andExpect(status().isForbidden());

        verify(territoryService, never()).updateTerritory(eq(1L), any());
        verify(territoryService, never()).deleteTerritory(1L);
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    void adminCanCreateUpdateAndDeleteTerritory() throws Exception {
        TerritoryResponse response = new TerritoryResponse();
        response.setTerritoryId(1L);
        response.setTerritoryName("Unawatuna");
        response.setTerritoryType("CUSTOM");
        response.setIsActive(false);

        when(territoryService.createTerritory(any())).thenReturn(response);
        when(territoryService.updateTerritory(eq(1L), any())).thenReturn(response);

        mockMvc().perform(post("/api/territories")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"territoryName\":\"Unawatuna\",\"territoryType\":\"CUSTOM\"}"))
                .andExpect(status().isCreated());

        mockMvc().perform(put("/api/territories/1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"territoryName\":\"Unawatuna\",\"territoryType\":\"CUSTOM\"}"))
                .andExpect(status().isOk());

        mockMvc().perform(delete("/api/territories/1"))
                .andExpect(status().isNoContent());

        verify(territoryService).createTerritory(any());
        verify(territoryService).updateTerritory(eq(1L), any());
        verify(territoryService).deleteTerritory(1L);
    }

    @Test
    void unauthenticatedCannotAccessAdminTerritoriesEndpoint() throws Exception {
        mockMvc().perform(get("/api/territories/admin"))
                .andExpect(status().isForbidden());

        verify(territoryService, never()).getAllTerritoriesForAdmin();
    }

    @Test
    @WithMockUser(roles = "CITIZEN")
    void citizenCannotAccessAdminTerritoriesEndpoint() throws Exception {
        mockMvc().perform(get("/api/territories/admin"))
                .andExpect(status().isForbidden());

        verify(territoryService, never()).getAllTerritoriesForAdmin();
    }

    @Test
    @WithMockUser(roles = "OFFICIAL")
    void officialCannotAccessAdminTerritoriesEndpoint() throws Exception {
        mockMvc().perform(get("/api/territories/admin"))
                .andExpect(status().isForbidden());

        verify(territoryService, never()).getAllTerritoriesForAdmin();
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    void adminCanAccessAdminTerritoriesEndpoint() throws Exception {
        TerritoryResponse response = new TerritoryResponse();
        response.setTerritoryId(1L);
        response.setTerritoryName("Unawatuna");
        response.setIsActive(false);

        when(territoryService.getAllTerritoriesForAdmin()).thenReturn(java.util.List.of(response));

        mockMvc().perform(get("/api/territories/admin"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].territoryId").value(1))
                .andExpect(jsonPath("$[0].territoryName").value("Unawatuna"));

        verify(territoryService).getAllTerritoriesForAdmin();
        verify(territoryService, never()).getTerritoryById(any());
    }

    @Test
    void unauthenticatedCannotGetTerritoryById() throws Exception {
        mockMvc().perform(get("/api/territories/1"))
                .andExpect(status().isForbidden());

        verify(territoryService, never()).getTerritoryById(1L);
    }

    @Test
    @WithMockUser(roles = "CITIZEN")
    void citizenCannotGetTerritoryById() throws Exception {
        mockMvc().perform(get("/api/territories/1"))
                .andExpect(status().isForbidden());

        verify(territoryService, never()).getTerritoryById(1L);
    }

    @Test
    @WithMockUser(roles = "OFFICIAL")
    void officialCannotGetTerritoryById() throws Exception {
        mockMvc().perform(get("/api/territories/1"))
                .andExpect(status().isForbidden());

        verify(territoryService, never()).getTerritoryById(1L);
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    void adminCanGetTerritoryById() throws Exception {
        TerritoryResponse response = new TerritoryResponse();
        response.setTerritoryId(1L);
        response.setTerritoryName("Unawatuna");
        when(territoryService.getTerritoryById(1L)).thenReturn(response);

        mockMvc().perform(get("/api/territories/1"))
                .andExpect(status().isOk());

        verify(territoryService).getTerritoryById(1L);
    }

    @Configuration
    @EnableWebMvc
    @EnableWebSecurity
    @EnableMethodSecurity
    static class TestConfig {

        @Bean
        TerritoryService territoryService() {
            return mock(TerritoryService.class);
        }

        @Bean
        TerritoryController territoryController(TerritoryService territoryService) {
            return new TerritoryController(territoryService);
        }

        @Bean
        GlobalExceptionHandler globalExceptionHandler() {
            return new GlobalExceptionHandler();
        }

        @Bean
        SecurityFilterChain testSecurityFilterChain(HttpSecurity http) throws Exception {
            http.csrf(AbstractHttpConfigurer::disable)
                    .authorizeHttpRequests(auth -> auth.anyRequest().authenticated());
            return http.build();
        }
    }
}
