package civicpulse_backend.security;

import civicpulse_backend.entity.AccountStatus;
import civicpulse_backend.entity.Department;
import civicpulse_backend.entity.Role;
import civicpulse_backend.entity.User;
import civicpulse_backend.repository.DepartmentRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DepartmentAuthenticationProviderTest {

    @Mock
    private DepartmentRepository departmentRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @InjectMocks
    private DepartmentAuthenticationProvider provider;

    private Department department;
    private User officialUser;

    @BeforeEach
    void setUp() {
        officialUser = new User();
        officialUser.setUserId(10L);
        officialUser.setFullName("Public Works");
        officialUser.setEmail("works@civicpulse.gov");
        officialUser.setPasswordHash("encoded-hash");
        officialUser.setRole(Role.OFFICIAL);
        officialUser.setAccountStatus(AccountStatus.ACTIVE);

        department = new Department("Public Works", "Roads", "0112223333", "works@civicpulse.gov", null);
        department.setDepartmentId(1L);
        department.setOfficialUser(officialUser);
    }

    @Test
    void authenticatesValidDepartmentOfficial() {
        when(departmentRepository.findByDepartmentNameIgnoreCase("Public Works"))
                .thenReturn(List.of(department));
        when(passwordEncoder.matches("secret123", "encoded-hash")).thenReturn(true);

        Authentication result = provider.authenticate(
                new UsernamePasswordAuthenticationToken("  Public Works ", "secret123"));

        assertTrue(result.isAuthenticated());
        assertNull(result.getCredentials());
        assertEquals("works@civicpulse.gov", result.getName());
        assertTrue(result.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_OFFICIAL")));
    }

    @Test
    void rejectsNonOfficialRole() {
        officialUser.setRole(Role.ADMIN);
        when(departmentRepository.findByDepartmentNameIgnoreCase("Public Works"))
                .thenReturn(List.of(department));

        assertThrows(BadCredentialsException.class, () -> provider.authenticate(
                new UsernamePasswordAuthenticationToken("Public Works", "secret123")));
    }

    @Test
    void rejectsWrongPassword() {
        when(departmentRepository.findByDepartmentNameIgnoreCase("Public Works"))
                .thenReturn(List.of(department));
        when(passwordEncoder.matches("wrong", "encoded-hash")).thenReturn(false);

        assertThrows(BadCredentialsException.class, () -> provider.authenticate(
                new UsernamePasswordAuthenticationToken("Public Works", "wrong")));
    }

    @Test
    void rejectsInactiveOrSuspendedAccount() {
        officialUser.setAccountStatus(AccountStatus.INACTIVE);
        when(departmentRepository.findByDepartmentNameIgnoreCase("Public Works"))
                .thenReturn(List.of(department));

        assertThrows(DisabledException.class, () -> provider.authenticate(
                new UsernamePasswordAuthenticationToken("Public Works", "secret123")));
    }

    @Test
    void rejectsDepartmentWithoutLinkedOfficialUser() {
        department.setOfficialUser(null);
        when(departmentRepository.findByDepartmentNameIgnoreCase("Public Works"))
                .thenReturn(List.of(department));

        assertThrows(BadCredentialsException.class, () -> provider.authenticate(
                new UsernamePasswordAuthenticationToken("Public Works", "secret123")));
    }

    @Test
    void rejectsDuplicateDepartmentNames() {
        Department duplicate = new Department("Public Works", "Other", null, null, null);
        duplicate.setDepartmentId(2L);
        when(departmentRepository.findByDepartmentNameIgnoreCase("Public Works"))
                .thenReturn(List.of(department, duplicate));

        assertThrows(BadCredentialsException.class, () -> provider.authenticate(
                new UsernamePasswordAuthenticationToken("Public Works", "secret123")));
    }
}
