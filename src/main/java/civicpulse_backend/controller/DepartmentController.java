package civicpulse_backend.controller;

import civicpulse_backend.dto.department.DepartmentCredentialsRequest;
import civicpulse_backend.dto.department.DepartmentRequest;
import civicpulse_backend.dto.department.DepartmentResponse;
import civicpulse_backend.service.DepartmentPasswordLaunchService;
import civicpulse_backend.service.DepartmentService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/departments")
public class DepartmentController {

    private final DepartmentService departmentService;
    private final DepartmentPasswordLaunchService passwordLaunchService;

    @Value("${civicpulse.app.base-url:}")
    private String configuredBaseUrl;

    public DepartmentController(
            DepartmentService departmentService,
            DepartmentPasswordLaunchService passwordLaunchService) {
        this.departmentService = departmentService;
        this.passwordLaunchService = passwordLaunchService;
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<DepartmentResponse> createDepartment(@Valid @RequestBody DepartmentRequest request) {
        DepartmentResponse response = departmentService.createDepartment(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping
    public ResponseEntity<List<DepartmentResponse>> getAllDepartments(@RequestParam(required = false) Long territoryId) {
        List<DepartmentResponse> response = departmentService.getAllDepartments(territoryId);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/{id}")
    public ResponseEntity<DepartmentResponse> getDepartmentById(@PathVariable Long id) {
        DepartmentResponse response = departmentService.getDepartmentById(id);
        return ResponseEntity.ok(response);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<DepartmentResponse> updateDepartment(@PathVariable Long id, @Valid @RequestBody DepartmentRequest request) {
        DepartmentResponse response = departmentService.updateDepartment(id, request);
        return ResponseEntity.ok(response);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteDepartment(@PathVariable Long id) {
        departmentService.deleteDepartment(id);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{id}/credentials")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<DepartmentResponse> provisionDepartmentAccount(
            @PathVariable Long id,
            @Valid @RequestBody DepartmentCredentialsRequest request) {
        DepartmentResponse response = departmentService.provisionDepartmentAccount(id, request.getPassword());
        return ResponseEntity.ok(response);
    }

    @PostMapping("/{id}/password-launch")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, String>> createDepartmentPasswordLaunchUrl(@PathVariable Long id) {
        String ticket = passwordLaunchService.createAdminLaunchTicket(id);
        String launchUrl = resolveBaseUrl() + "/account/department-password?ticket=" + ticket;
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("launchUrl", launchUrl));
    }

    @PostMapping("/me/change-password-launch")
    @PreAuthorize("hasRole('OFFICIAL')")
    public ResponseEntity<Map<String, String>> createDepartmentSelfChangePasswordLaunchUrl() {
        String ticket = passwordLaunchService.createDepartmentSelfChangeTicket();
        String launchUrl = resolveBaseUrl() + "/account/department-change-password?ticket=" + ticket;
        return ResponseEntity.ok(Map.of("launchUrl", launchUrl));
    }

    private String resolveBaseUrl() {
        if (configuredBaseUrl != null && !configuredBaseUrl.isBlank()) {
            return configuredBaseUrl.trim().replaceAll("/+$", "");
        }
        return ServletUriComponentsBuilder.fromCurrentContextPath().build().toUriString();
    }
}
