package civicpulse_backend.service;

import civicpulse_backend.dto.territory.TerritoryRequest;
import civicpulse_backend.dto.territory.TerritoryResponse;
import civicpulse_backend.entity.Territory;
import civicpulse_backend.exception.ConflictException;
import civicpulse_backend.exception.ResourceNotFoundException;
import civicpulse_backend.repository.DepartmentRepository;
import civicpulse_backend.repository.IssueRepository;
import civicpulse_backend.repository.TerritoryRepository;
import civicpulse_backend.repository.UserRepository;
import org.locationtech.jts.geom.Geometry;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class TerritoryService {

    private final TerritoryRepository territoryRepository;
    private final DepartmentRepository departmentRepository;
    private final IssueRepository issueRepository;
    private final UserRepository userRepository;
    private final GeoJsonPolygonValidator geoJsonPolygonValidator;

    public TerritoryService(TerritoryRepository territoryRepository,
                            DepartmentRepository departmentRepository,
                            IssueRepository issueRepository,
                            UserRepository userRepository,
                            GeoJsonPolygonValidator geoJsonPolygonValidator) {
        this.territoryRepository = territoryRepository;
        this.departmentRepository = departmentRepository;
        this.issueRepository = issueRepository;
        this.userRepository = userRepository;
        this.geoJsonPolygonValidator = geoJsonPolygonValidator;
    }

    @Transactional
    public TerritoryResponse createTerritory(TerritoryRequest request) {
        rejectParentTerritory(request);

        String normalizedName = request.getTerritoryName().trim();
        ensureUniqueName(normalizedName, null);

        boolean active = Boolean.TRUE.equals(request.getIsActive());
        String normalizedGeometry = normalizeBoundaryGeometry(request.getBoundaryGeometry());
        Geometry parsedGeometry = validateBoundaryForState(normalizedGeometry, active);

        if (active) {
            ensureNoAreaOverlapWithActiveTerritories(parsedGeometry, null);
        }

        Territory territory = new Territory();
        territory.setTerritoryName(normalizedName);
        territory.setTerritoryType(request.getTerritoryType());
        territory.setBoundaryGeometry(normalizedGeometry);
        territory.setIsActive(active);
        territory.setCreatedAt(LocalDateTime.now());

        Territory saved = territoryRepository.save(territory);
        return TerritoryResponse.fromEntity(saved);
    }

    @Transactional(readOnly = true)
    public List<TerritoryResponse> getAllTerritories() {
        return territoryRepository.findAll().stream()
                .filter(t -> Boolean.TRUE.equals(t.getIsActive()))
                .map(TerritoryResponse::fromSummaryEntity)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<TerritoryResponse> getAllTerritoriesForAdmin() {
        return territoryRepository.findAll().stream()
                .map(TerritoryResponse::fromEntity)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public TerritoryResponse getTerritoryById(Long id) {
        Territory territory = territoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Territory not found with id: " + id));
        return TerritoryResponse.fromEntity(territory);
    }

    @Transactional
    public TerritoryResponse updateTerritory(Long id, TerritoryRequest request) {
        rejectParentTerritory(request);

        Territory territory = territoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Territory not found with id: " + id));

        String normalizedName = request.getTerritoryName().trim();
        ensureUniqueName(normalizedName, id);

        boolean active = request.getIsActive() != null
                ? request.getIsActive()
                : Boolean.TRUE.equals(territory.getIsActive());
        boolean clearBoundary = Boolean.TRUE.equals(request.getClearBoundary());
        String incomingGeometry = normalizeBoundaryGeometry(request.getBoundaryGeometry());

        if (clearBoundary && incomingGeometry != null) {
            throw new IllegalArgumentException(
                    "Cannot both provide a boundaryGeometry and set clearBoundary=true");
        }

        String nextBoundaryGeometry;
        Geometry parsedGeometry = null;
        if (clearBoundary) {
            nextBoundaryGeometry = null;
            parsedGeometry = validateBoundaryForState(null, active);
        } else if (incomingGeometry != null) {
            nextBoundaryGeometry = incomingGeometry;
            parsedGeometry = validateBoundaryForState(incomingGeometry, active);
        } else {
            // Preserve existing boundary (including legacy geometry) when not explicitly replaced or cleared
            nextBoundaryGeometry = territory.getBoundaryGeometry();
            if (active) {
                parsedGeometry = validateBoundaryForState(
                        normalizeBoundaryGeometry(nextBoundaryGeometry), true);
            }
        }

        if (active) {
            ensureNoAreaOverlapWithActiveTerritories(parsedGeometry, id);
        }

        territory.setTerritoryName(normalizedName);
        territory.setTerritoryType(request.getTerritoryType());
        territory.setBoundaryGeometry(nextBoundaryGeometry);
        territory.setIsActive(active);
        // Preserve any legacy parentTerritory association untouched.

        Territory saved = territoryRepository.save(territory);
        return TerritoryResponse.fromEntity(saved);
    }

    @Transactional
    public void deleteTerritory(Long id) {
        if (!territoryRepository.existsById(id)) {
            throw new ResourceNotFoundException("Territory not found with id: " + id);
        }

        List<String> references = new ArrayList<>();
        if (issueRepository.existsByTerritory_TerritoryId(id)) {
            references.add("issues");
        }
        if (departmentRepository.existsByTerritory_TerritoryId(id)) {
            references.add("departments");
        }
        if (userRepository.existsByTerritoryId(id)) {
            references.add("users");
        }
        if (territoryRepository.existsByParentTerritory_TerritoryId(id)) {
            references.add("child territories");
        }

        if (!references.isEmpty()) {
            throw new ConflictException(
                    "Cannot delete territory because it is referenced by existing " + String.join(", ", references));
        }

        territoryRepository.deleteById(id);
    }

    @Transactional(readOnly = true)
    public TerritoryResponse lookupTerritoryByCoordinates(Double latitude, Double longitude) {
        Territory resolved = resolveTerritoryForCoordinates(latitude, longitude);
        return TerritoryResponse.fromSummaryEntity(resolved);
    }

    @Transactional(readOnly = true)
    public Territory resolveTerritoryForCoordinates(Double latitude, Double longitude) {
        if (latitude == null || longitude == null || !Double.isFinite(latitude) || !Double.isFinite(longitude)) {
            throw new IllegalArgumentException("Valid latitude and longitude coordinates are required");
        }
        if (latitude < -90.0 || latitude > 90.0 || longitude < -180.0 || longitude > 180.0) {
            throw new IllegalArgumentException("Coordinates are out of valid geographic range");
        }

        List<Territory> candidates = territoryRepository.findAll();
        List<Territory> matches = new ArrayList<>();

        for (Territory territory : candidates) {
            if (!Boolean.TRUE.equals(territory.getIsActive())) {
                continue;
            }
            Geometry geometry = geoJsonPolygonValidator.tryParseValidGeoJson(territory.getBoundaryGeometry());
            if (geometry == null) {
                continue;
            }
            if (geoJsonPolygonValidator.coversPoint(geometry, latitude, longitude)) {
                matches.add(territory);
            }
        }

        if (matches.isEmpty()) {
            throw new ResourceNotFoundException(
                    "The selected location is outside supported CivicPulse territories");
        }
        if (matches.size() > 1) {
            throw new ConflictException(
                    "The selected location matches multiple active territories; please contact an administrator to resolve overlapping boundaries");
        }

        return matches.get(0);
    }

    private void rejectParentTerritory(TerritoryRequest request) {
        if (request.getParentTerritoryId() != null) {
            throw new IllegalArgumentException(
                    "Parent territory is not supported; CivicPulse territories use a flat model");
        }
    }

    private void ensureUniqueName(String normalizedName, Long excludeId) {
        List<Territory> existing = territoryRepository.findByTerritoryNameIgnoreCase(normalizedName);
        for (Territory candidate : existing) {
            if (excludeId == null || !excludeId.equals(candidate.getTerritoryId())) {
                throw new ConflictException("Territory already exists with name: " + normalizedName);
            }
        }
    }

    private String normalizeBoundaryGeometry(String rawGeometry) {
        if (rawGeometry == null) {
            return null;
        }
        String trimmed = rawGeometry.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private Geometry validateBoundaryForState(String normalizedGeometry, boolean active) {
        if (normalizedGeometry == null) {
            if (active) {
                throw new IllegalArgumentException(
                        "Active territories must have a valid GeoJSON Polygon or MultiPolygon boundary");
            }
            return null;
        }
        return geoJsonPolygonValidator.parseAndValidate(normalizedGeometry);
    }

    private void ensureNoAreaOverlapWithActiveTerritories(Geometry newGeometry, Long excludeId) {
        for (Territory existing : territoryRepository.findAll()) {
            if (excludeId != null && excludeId.equals(existing.getTerritoryId())) {
                continue;
            }
            if (!Boolean.TRUE.equals(existing.getIsActive())) {
                continue;
            }
            Geometry existingGeometry = geoJsonPolygonValidator.tryParseValidGeoJson(existing.getBoundaryGeometry());
            if (existingGeometry == null) {
                continue;
            }
            if (geoJsonPolygonValidator.hasAreaOverlap(newGeometry, existingGeometry)) {
                throw new ConflictException(
                        "Territory boundary overlaps with active territory: " + existing.getTerritoryName());
            }
        }
    }
}
