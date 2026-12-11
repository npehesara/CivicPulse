package civicpulse_backend.controller;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class DepartmentLoginViewControllerTest {

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new DepartmentLoginViewController()).build();
    }

    @Test
    void rendersDepartmentPortalLoginPageWithExpectedFields() throws Exception {
        mockMvc.perform(get("/department/login")
                        .param("return_to", "/oauth2/authorize?client_id=civicpulse-department-web-client"))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.TEXT_HTML))
                .andExpect(content().string(containsString("Department Portal")))
                .andExpect(content().string(containsString("name=\"departmentName\"")))
                .andExpect(content().string(containsString("name=\"password\"")))
                .andExpect(content().string(containsString("id=\"toggle-password\"")))
                .andExpect(content().string(containsString("Sign In")))
                .andExpect(content().string(containsString("name=\"return_to\"")))
                .andExpect(content().string(containsString("action=\"/department/login?return_to=")));
    }

    @Test
    void rendersErrorAndLogoutBannersWhenRequested() throws Exception {
        mockMvc.perform(get("/department/login").param("error", ""))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Invalid department name or password")));

        mockMvc.perform(get("/department/login").param("logout", ""))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("You have been signed out of the Department Portal.")));
    }
}
