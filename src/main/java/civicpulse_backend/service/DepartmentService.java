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
import civicpulse_backend.exception.ResourceNotFoundException;
import civicpulse_backend.repository.DepartmentRepository;
import civicpulse_backend.repository.TerritoryRepository;
import civicpulse_backend.repository.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class DepartmentService {

    private final DepartmentRepository departmentRepository;
    private final TerritoryRepository territoryRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public DepartmentService(DepartmentRepository departmentRepository,
                             TerritoryRepository territoryRepository,
                             UserRepository userRepository,
                             PasswordEncoder passwordEncoder) {
        this.departmentRepository = departmentRepository;
        this.territoryRepository = territoryRepository;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional
    public DepartmentResponse createDepartment(DepartmentRequest request) {
        String trimmedName = request.getDepartmentName().trim();
        if (!departmentRepository.findByDepartmentNameIgnoreCase(trimmedName).isEmpty()) {
            throw new ConflictException("Department already exists with name: " + trimmedName);
        }

        Department department = new Department();
        department.setDepartmentName(trimmedName);
        department.setDescription(request.getDescription());
        department.setContactNumber(request.getContactNumber());
        department.setEmail(request.getEmail() != null && !request.getEmail().isBlank()
                ? request.getEmail().trim().toLowerCase()
                : null);

        if (request.getTerritoryId() != null) {
            Territory territory = territoryRepository.findById(request.getTerritoryId())
                    .orElseThrow(() -> new ResourceNotFoundException("Territory not found with id: " + request.getTerritoryId()));
            department.setTerritory(territory);
        }

        Department saved = departmentRepository.save(department);
        if (request.getOfficialPassword() != null && !request.getOfficialPassword().isBlank()) {
            saved = attachOrUpdateOfficialAccount(saved, request.getOfficialPassword());
        }
        return DepartmentResponse.fromEntity(saved);
    }

    @Transactional(readOnly = true)
    public List<DepartmentResponse> getAllDepartments(Long territoryId) {
        List<Department> departments;
        if (territoryId != null) {
            departments = departmentRepository.findByTerritory_TerritoryId(territoryId);
        } else {
            departments = departmentRepository.findAll();
        }
        return departments.stream()
                .map(DepartmentResponse::fromEntity)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public DepartmentResponse getDepartmentById(Long id) {
        Department department = departmentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Department not found with id: " + id));
        return DepartmentResponse.fromEntity(department);
    }

    @Transactional
    public DepartmentResponse updateDepartment(Long id, DepartmentRequest request) {
        Department department = departmentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Department not found with id: " + id));

        String trimmedName = request.getDepartmentName().trim();
        boolean nameConflict = departmentRepository.findByDepartmentNameIgnoreCase(trimmedName).stream()
                .anyMatch(existing -> !existing.getDepartmentId().equals(id));
        if (nameConflict) {
            throw new ConflictException("Department already exists with name: " + trimmedName);
        }

        department.setDepartmentName(trimmedName);
        department.setDescription(request.getDescription());
        department.setContactNumber(request.getContactNumber());
        department.setEmail(request.getEmail() != null && !request.getEmail().isBlank()
                ? request.getEmail().trim().toLowerCase()
                : null);

        if (request.getTerritoryId() != null) {
            Territory territory = territoryRepository.findById(request.getTerritoryId())
                    .orElseThrow(() -> new ResourceNotFoundException("Territory not found with id: " + request.getTerritoryId()));
            department.setTerritory(territory);
        } else {
            department.setTerritory(null);
        }

        Department saved = departmentRepository.save(department);
        if (request.getOfficialPassword() != null && !request.getOfficialPassword().isBlank()) {
            saved = attachOrUpdateOfficialAccount(saved, request.getOfficialPassword());
        } else if (saved.getOfficialUser() != null) {
            syncOfficialUserMetadata(saved, saved.getOfficialUser());
        }
        return DepartmentResponse.fromEntity(saved);
    }

    @Transactional
    public DepartmentResponse provisionDepartmentAccount(Long id, String rawPassword) {
        Department department = departmentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Department not found with id: " + id));
        Department saved = attachOrUpdateOfficialAccount(department, rawPassword);
        return DepartmentResponse.fromEntity(saved);
    }

    private Department attachOrUpdateOfficialAccount(Department department, String rawPassword) {
        if (rawPassword == null || rawPassword.isBlank()) {
            throw new IllegalArgumentException("Department account password cannot be blank or whitespace only");
        }
        if (rawPassword.length() < 8 || rawPassword.length() > 100) {
            throw new IllegalArgumentException("Department account password must be between 8 and 100 characters");
        }

        User officialUser = department.getOfficialUser();
        if (officialUser == null) {
            String candidateEmail = resolveDepartmentAccountEmail(department);
            if (userRepository.existsByEmail(candidateEmail)) {
                throw new DuplicateEmailException(
                        "Email " + candidateEmail + " is already in use by another user account");
            }
            officialUser = new User();
            officialUser.setEmail(candidateEmail);
            officialUser.setRole(Role.OFFICIAL);
            officialUser.setAccountStatus(AccountStatus.ACTIVE);
        }

        officialUser.setFullName(department.getDepartmentName());
        officialUser.setPhoneNumber(department.getContactNumber());
        officialUser.setTerritoryId(department.getTerritory() != null ? department.getTerritory().getTerritoryId() : null);
        officialUser.setPasswordHash(passwordEncoder.encode(rawPassword));
        officialUser.setRole(Role.OFFICIAL);
        officialUser.setAccountStatus(AccountStatus.ACTIVE);
        officialUser.setTokenVersion((officialUser.getTokenVersion() == null ? 0L : officialUser.getTokenVersion()) + 1L);
        officialUser.setPasswordChangedAt(Instant.now());

        User savedUser = userRepository.save(officialUser);
        department.setOfficialUser(savedUser);
        return departmentRepository.save(department);
    }

    private void syncOfficialUserMetadata(Department department, User officialUser) {
        officialUser.setFullName(department.getDepartmentName());
        officialUser.setPhoneNumber(department.getContactNumber());
        officialUser.setTerritoryId(department.getTerritory() != null ? department.getTerritory().getTerritoryId() : null);
        userRepository.save(officialUser);
    }

    private String resolveDepartmentAccountEmail(Department department) {
        if (department.getEmail() != null && !department.getEmail().isBlank()) {
            return department.getEmail().trim().toLowerCase();
        }
        String slug = department.getDepartmentName()
                .trim()
                .toLowerCase()
                .replaceAll("[^a-z0-9]+", ".")
                .replaceAll("^\\.|\\.$", "");
        if (slug.isEmpty()) {
            slug = "department";
        }
        String suffix = department.getDepartmentId() != null ? "." + department.getDepartmentId() : "";
        return "dept." + slug + suffix + "@civicpulse.internal";
    }

    @Transactional
    public void deleteDepartment(Long id) {
        Department department = departmentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Department not found with id: " + id));

        User officialUser = department.getOfficialUser();
        if (officialUser != null) {
            officialUser.setAccountStatus(AccountStatus.INACTIVE);
            userRepository.save(officialUser);
            department.setOfficialUser(null);
        }

        departmentRepository.delete(department);
    }
}
