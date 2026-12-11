package civicpulse_backend.service;

import civicpulse_backend.dto.department.DepartmentRequest;
import civicpulse_backend.dto.department.DepartmentResponse;
import civicpulse_backend.entity.AccountStatus;
import civicpulse_backend.entity.Department;
import civicpulse_backend.entity.Role;
import civicpulse_backend.entity.Territory;
import civicpulse_backend.entity.User;
import civicpulse_backend.exception.ConflictException;
import civicpulse_backend.exception.DuplicateEmailException;
import civicpulse_backend.repository.DepartmentRepository;
import civicpulse_backend.repository.TerritoryRepository;
import civicpulse_backend.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class DepartmentServiceTest {

    @Mock
    private DepartmentRepository departmentRepository;

    @Mock
    private TerritoryRepository territoryRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @InjectMocks
    private DepartmentService departmentService;

    private Department department;
    private Territory territory;

    @BeforeEach
    void setUp() {
        territory = new Territory("Colombo", "CITY", null, null);
        territory.setTerritoryId(1L);

        department = new Department("Public Works", "Road maintenance", "0112345678", "works@colombo.gov", territory);
        department.setDepartmentId(1L);
    }

    @Test
    void shouldCreateDepartmentSuccessfully() {
        DepartmentRequest request = new DepartmentRequest("Public Works", "Road maintenance", "0112345678", "works@colombo.gov", 1L);
        when(territoryRepository.findById(1L)).thenReturn(Optional.of(territory));
        when(departmentRepository.save(any(Department.class))).thenReturn(department);

        DepartmentResponse response = departmentService.createDepartment(request);
        assertNotNull(response);
        assertEquals("Public Works", response.getDepartmentName());
    }

    @Test
    void shouldGetDepartmentById() {
        when(departmentRepository.findById(1L)).thenReturn(Optional.of(department));

        DepartmentResponse response = departmentService.getDepartmentById(1L);
        assertNotNull(response);
        assertEquals(1L, response.getDepartmentId());
    }

    @Test
    void shouldGetAllDepartments() {
        when(departmentRepository.findAll()).thenReturn(List.of(department));

        List<DepartmentResponse> list = departmentService.getAllDepartments(null);
        assertEquals(1, list.size());
    }

    @Test
    void shouldDeleteDepartment() {
        when(departmentRepository.findById(1L)).thenReturn(Optional.of(department));

        departmentService.deleteDepartment(1L);
        verify(departmentRepository).delete(department);
    }

    @Test
    void shouldDeactivateLinkedOfficialUserWhenDeletingDepartment() {
        User officialUser = new User();
        officialUser.setUserId(42L);
        officialUser.setRole(Role.OFFICIAL);
        officialUser.setAccountStatus(AccountStatus.ACTIVE);
        department.setOfficialUser(officialUser);

        when(departmentRepository.findById(1L)).thenReturn(Optional.of(department));

        departmentService.deleteDepartment(1L);

        assertEquals(AccountStatus.INACTIVE, officialUser.getAccountStatus());
        verify(userRepository).save(officialUser);
        verify(departmentRepository).delete(department);
    }

    @Test
    void shouldRejectDuplicateDepartmentNameCaseInsensitively() {
        DepartmentRequest request = new DepartmentRequest("public works", "Roads", "0112345678", "new@colombo.gov", 1L);
        when(departmentRepository.findByDepartmentNameIgnoreCase("public works")).thenReturn(List.of(department));

        assertThrows(ConflictException.class, () -> departmentService.createDepartment(request));
        verify(departmentRepository, never()).save(any());
    }

    @Test
    void shouldNotResetPasswordWhenUpdatingDepartmentWithoutOfficialPassword() {
        User officialUser = new User();
        officialUser.setUserId(42L);
        officialUser.setPasswordHash("existing-bcrypt-hash");
        officialUser.setRole(Role.OFFICIAL);
        officialUser.setAccountStatus(AccountStatus.ACTIVE);
        department.setOfficialUser(officialUser);

        DepartmentRequest request = new DepartmentRequest("Public Works", "Updated desc", "0119998888", "works@colombo.gov", 1L);
        when(departmentRepository.findById(1L)).thenReturn(Optional.of(department));
        when(departmentRepository.findByDepartmentNameIgnoreCase("Public Works")).thenReturn(List.of(department));
        when(territoryRepository.findById(1L)).thenReturn(Optional.of(territory));
        when(departmentRepository.save(any(Department.class))).thenAnswer(invocation -> invocation.getArgument(0));

        DepartmentResponse response = departmentService.updateDepartment(1L, request);

        assertNotNull(response);
        assertEquals("existing-bcrypt-hash", officialUser.getPasswordHash());
        verify(passwordEncoder, never()).encode(any());
    }

    @Test
    void shouldRejectEmailConflictWithExistingUserWhenProvisioning() {
        when(departmentRepository.findById(1L)).thenReturn(Optional.of(department));
        when(userRepository.existsByEmail("works@colombo.gov")).thenReturn(true);

        assertThrows(DuplicateEmailException.class,
                () -> departmentService.provisionDepartmentAccount(1L, "SecurePass123"));
        verify(userRepository, never()).save(any());
    }

    @Test
    void shouldProvisionOfficialAccountForDepartment() {
        when(departmentRepository.findById(1L)).thenReturn(Optional.of(department));
        when(userRepository.existsByEmail("works@colombo.gov")).thenReturn(false);
        when(passwordEncoder.encode("SecurePass123")).thenReturn("$2a$10$hashed");
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> {
            User u = invocation.getArgument(0);
            u.setUserId(42L);
            return u;
        });
        when(departmentRepository.save(any(Department.class))).thenAnswer(invocation -> invocation.getArgument(0));

        DepartmentResponse response = departmentService.provisionDepartmentAccount(1L, "SecurePass123");

        assertNotNull(response);
        assertTrue(response.isHasAccount());
        assertNotNull(department.getOfficialUser());
        assertEquals(Role.OFFICIAL, department.getOfficialUser().getRole());
        assertEquals(AccountStatus.ACTIVE, department.getOfficialUser().getAccountStatus());
        assertEquals("works@colombo.gov", department.getOfficialUser().getEmail());
        assertEquals("$2a$10$hashed", department.getOfficialUser().getPasswordHash());
    }
}
