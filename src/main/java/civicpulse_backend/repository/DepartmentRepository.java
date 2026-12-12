package civicpulse_backend.repository;

import civicpulse_backend.entity.Department;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface DepartmentRepository extends JpaRepository<Department, Long> {
    List<Department> findByTerritory_TerritoryId(Long territoryId);

    boolean existsByTerritory_TerritoryId(Long territoryId);

    List<Department> findByDepartmentNameIgnoreCase(String departmentName);

    Optional<Department> findByOfficialUser_UserId(Long userId);
}
