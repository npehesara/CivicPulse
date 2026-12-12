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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TerritoryServiceTest {

    @Mock
    private TerritoryRepository territoryRepository;

    @Mock
    private DepartmentRepository departmentRepository;

    @Mock
    private IssueRepository issueRepository;

    @Mock
    private UserRepository userRepository;

    private GeoJsonPolygonValidator geoJsonPolygonValidator;
    private TerritoryService territoryService;

    private static final String SQUARE_ONE = """
            {"type":"Polygon","coordinates":[[[79.80,6.85],[79.90,6.85],[79.90,6.95],[79.80,6.95],[79.80,6.85]]]}""";

    private static final String TOUCHING_SQUARE = """
            {"type":"Polygon","coordinates":[[[79.90,6.85],[80.00,6.85],[80.00,6.95],[79.90,6.95],[79.90,6.85]]]}""";

    private static final String OVERLAPPING_SQUARE = """
            {"type":"Polygon","coordinates":[[[79.85,6.85],[79.95,6.85],[79.95,6.95],[79.85,6.95],[79.85,6.85]]]}""";

    private static final String POLYGON_WITH_HOLE = """
            {
              "type": "Polygon",
              "coordinates": [
                [[79.80,6.80],[80.00,6.80],[80.00,7.00],[79.80,7.00],[79.80,6.80]],
                [[79.85,6.85],[79.95,6.85],[79.95,6.95],[79.85,6.95],[79.85,6.85]]
              ]
            }""";

    private static final String MULTI_POLYGON = """
            {
              "type": "MultiPolygon",
              "coordinates": [
                [[[80.02,7.02],[80.08,7.02],[80.08,7.08],[80.02,7.08],[80.02,7.02]]],
                [[[80.10,7.10],[80.20,7.10],[80.20,7.20],[80.10,7.20],[80.10,7.10]]]
              ]
            }""";

    @BeforeEach
    void setUp() {
        geoJsonPolygonValidator = new GeoJsonPolygonValidator();
        territoryService = new TerritoryService(
                territoryRepository,
                departmentRepository,
                issueRepository,
                userRepository,
                geoJsonPolygonValidator
        );
    }

    @Test
    void createTerritory_defaultsToInactiveAndCreatesFlatTerritory() {
        TerritoryRequest request = new TerritoryRequest();
        request.setTerritoryName("  Colombo Central  ");
        request.setTerritoryType("CUSTOM");
        request.setBoundaryGeometry(SQUARE_ONE);

        when(territoryRepository.findByTerritoryNameIgnoreCase("Colombo Central")).thenReturn(List.of());
        when(territoryRepository.save(any(Territory.class))).thenAnswer(inv -> {
            Territory t = inv.getArgument(0);
            t.setTerritoryId(10L);
            return t;
        });

        TerritoryResponse response = territoryService.createTerritory(request);

        assertEquals(10L, response.getTerritoryId());
        assertEquals("Colombo Central", response.getTerritoryName());
        assertFalse(response.getIsActive());
    }

    @Test
    void updateTerritory_preservesLegacyParentAndUpdatesFields() {
        Territory legacyParent = territory(1L, "Southern Province", null, false);
        Territory existing = territory(2L, "Galle", SQUARE_ONE, false);
        existing.setParentTerritory(legacyParent);

        TerritoryRequest request = new TerritoryRequest();
        request.setTerritoryName("Galle Updated");
        request.setTerritoryType("CUSTOM");
        request.setBoundaryGeometry(SQUARE_ONE);
        request.setIsActive(true);

        when(territoryRepository.findById(2L)).thenReturn(Optional.of(existing));
        when(territoryRepository.findByTerritoryNameIgnoreCase("Galle Updated")).thenReturn(List.of());
        when(territoryRepository.findAll()).thenReturn(List.of(existing));
        when(territoryRepository.save(any(Territory.class))).thenAnswer(inv -> inv.getArgument(0));

        TerritoryResponse response = territoryService.updateTerritory(2L, request);

        assertEquals("Galle Updated", response.getTerritoryName());
        assertTrue(response.getIsActive());
        assertNotNull(existing.getParentTerritory());
        assertEquals(1L, existing.getParentTerritory().getTerritoryId());
    }

    @Test
    void createAndUpdateTerritory_rejectNonNullParentTerritoryId() {
        TerritoryRequest request = new TerritoryRequest();
        request.setTerritoryName("Unawatuna");
        request.setTerritoryType("CUSTOM");
        request.setParentTerritoryId(1L);

        assertThrows(IllegalArgumentException.class, () -> territoryService.createTerritory(request));
        assertThrows(IllegalArgumentException.class, () -> territoryService.updateTerritory(2L, request));
        verify(territoryRepository, never()).save(any());
    }

    @Test
    void createTerritory_rejectsCaseInsensitiveDuplicateName() {
        Territory existing = territory(1L, "Colombo Central", SQUARE_ONE, false);
        TerritoryRequest request = new TerritoryRequest();
        request.setTerritoryName("colombo central");
        request.setTerritoryType("CUSTOM");

        when(territoryRepository.findByTerritoryNameIgnoreCase("colombo central")).thenReturn(List.of(existing));

        assertThrows(ConflictException.class, () -> territoryService.createTerritory(request));
    }

    @Test
    void createTerritory_rejectsMalformedAndUnsupportedGeoJson() {
        when(territoryRepository.findByTerritoryNameIgnoreCase(any())).thenReturn(List.of());

        TerritoryRequest malformed = new TerritoryRequest();
        malformed.setTerritoryName("Bad JSON");
        malformed.setTerritoryType("CUSTOM");
        malformed.setBoundaryGeometry("{not-json");
        assertThrows(IllegalArgumentException.class, () -> territoryService.createTerritory(malformed));

        TerritoryRequest pointType = new TerritoryRequest();
        pointType.setTerritoryName("Point Geo");
        pointType.setTerritoryType("CUSTOM");
        pointType.setBoundaryGeometry("{\"type\":\"Point\",\"coordinates\":[79.85,6.90]}");
        assertThrows(IllegalArgumentException.class, () -> territoryService.createTerritory(pointType));
    }

    @Test
    void createTerritory_rejectsInvalidCoordinateOrderAndRanges() {
        when(territoryRepository.findByTerritoryNameIgnoreCase(any())).thenReturn(List.of());

        // Latitude > 90 (e.g. swapped [lat, lon] where lon > 90 placed in lat slot)
        TerritoryRequest outOfRangeLat = new TerritoryRequest();
        outOfRangeLat.setTerritoryName("Swapped");
        outOfRangeLat.setTerritoryType("CUSTOM");
        outOfRangeLat.setBoundaryGeometry(
                "{\"type\":\"Polygon\",\"coordinates\":[[[6.85,95.80],[6.85,95.90],[6.95,95.90],[6.95,95.80],[6.85,95.80]]]}");
        assertThrows(IllegalArgumentException.class, () -> territoryService.createTerritory(outOfRangeLat));

        // Longitude > 180
        TerritoryRequest outOfRangeLon = new TerritoryRequest();
        outOfRangeLon.setTerritoryName("LonOverflow");
        outOfRangeLon.setTerritoryType("CUSTOM");
        outOfRangeLon.setBoundaryGeometry(
                "{\"type\":\"Polygon\",\"coordinates\":[[[181.0,6.85],[182.0,6.85],[182.0,6.95],[181.0,6.95],[181.0,6.85]]]}");
        assertThrows(IllegalArgumentException.class, () -> territoryService.createTerritory(outOfRangeLon));
    }

    @Test
    void createTerritory_rejectsUnclosedRingAndInsufficientPositions() {
        when(territoryRepository.findByTerritoryNameIgnoreCase(any())).thenReturn(List.of());

        TerritoryRequest unclosed = new TerritoryRequest();
        unclosed.setTerritoryName("Unclosed");
        unclosed.setTerritoryType("CUSTOM");
        unclosed.setBoundaryGeometry(
                "{\"type\":\"Polygon\",\"coordinates\":[[[79.80,6.85],[79.90,6.85],[79.90,6.95],[79.80,6.95]]]}");
        assertThrows(IllegalArgumentException.class, () -> territoryService.createTerritory(unclosed));

        TerritoryRequest tooFew = new TerritoryRequest();
        tooFew.setTerritoryName("TooFew");
        tooFew.setTerritoryType("CUSTOM");
        tooFew.setBoundaryGeometry(
                "{\"type\":\"Polygon\",\"coordinates\":[[[79.80,6.85],[79.90,6.85],[79.80,6.85]]]}");
        assertThrows(IllegalArgumentException.class, () -> territoryService.createTerritory(tooFew));
    }

    @Test
    void createTerritory_rejectsZeroAreaAndSelfIntersectingPolygons() {
        when(territoryRepository.findByTerritoryNameIgnoreCase(any())).thenReturn(List.of());

        TerritoryRequest zeroArea = new TerritoryRequest();
        zeroArea.setTerritoryName("Collinear");
        zeroArea.setTerritoryType("CUSTOM");
        zeroArea.setBoundaryGeometry(
                "{\"type\":\"Polygon\",\"coordinates\":[[[79.80,6.85],[79.85,6.85],[79.90,6.85],[79.80,6.85]]]}");
        assertThrows(IllegalArgumentException.class, () -> territoryService.createTerritory(zeroArea));

        TerritoryRequest bowtie = new TerritoryRequest();
        bowtie.setTerritoryName("Bowtie");
        bowtie.setTerritoryType("CUSTOM");
        bowtie.setBoundaryGeometry(
                "{\"type\":\"Polygon\",\"coordinates\":[[[79.80,6.85],[79.90,6.95],[79.90,6.85],[79.80,6.95],[79.80,6.85]]]}");
        assertThrows(IllegalArgumentException.class, () -> territoryService.createTerritory(bowtie));
    }

    @Test
    void createTerritory_rejectsActiveTerritoryWithoutBoundary() {
        when(territoryRepository.findByTerritoryNameIgnoreCase("NoBoundary")).thenReturn(List.of());

        TerritoryRequest request = new TerritoryRequest();
        request.setTerritoryName("NoBoundary");
        request.setTerritoryType("CUSTOM");
        request.setIsActive(true);
        request.setBoundaryGeometry("   ");

        assertThrows(IllegalArgumentException.class, () -> territoryService.createTerritory(request));
    }

    @Test
    void createTerritory_rejectsAreaOverlapWithActiveTerritory_butAllowsTouchingBoundary() {
        Territory existingActive = territory(1L, "Existing", SQUARE_ONE, true);
        when(territoryRepository.findByTerritoryNameIgnoreCase(any())).thenReturn(List.of());
        when(territoryRepository.findAll()).thenReturn(List.of(existingActive));

        TerritoryRequest overlapping = new TerritoryRequest();
        overlapping.setTerritoryName("Overlapping");
        overlapping.setTerritoryType("CUSTOM");
        overlapping.setBoundaryGeometry(OVERLAPPING_SQUARE);
        overlapping.setIsActive(true);
        assertThrows(ConflictException.class, () -> territoryService.createTerritory(overlapping));

        TerritoryRequest touching = new TerritoryRequest();
        touching.setTerritoryName("Touching");
        touching.setTerritoryType("CUSTOM");
        touching.setBoundaryGeometry(TOUCHING_SQUARE);
        touching.setIsActive(true);
        when(territoryRepository.save(any(Territory.class))).thenAnswer(inv -> {
            Territory saved = inv.getArgument(0);
            saved.setTerritoryId(2L);
            return saved;
        });

        TerritoryResponse saved = territoryService.createTerritory(touching);
        assertEquals(2L, saved.getTerritoryId());
        assertTrue(saved.getIsActive());
    }

    @Test
    void resolveTerritoryForCoordinates_respectsHolesAndMultiPolygons() {
        Territory donut = territory(1L, "Donut", POLYGON_WITH_HOLE, true);
        Territory multi = territory(2L, "Multi", MULTI_POLYGON, true);

        when(territoryRepository.findAll()).thenReturn(List.of(donut, multi));

        // Inside outer ring of Donut, outside hole
        Territory resolvedDonut = territoryService.resolveTerritoryForCoordinates(6.82, 79.82);
        assertEquals("Donut", resolvedDonut.getTerritoryName());

        // Inside hole of Donut -> outside supported territories
        assertThrows(ResourceNotFoundException.class,
                () -> territoryService.resolveTerritoryForCoordinates(6.90, 79.90));

        // Inside second polygon of MultiPolygon
        Territory resolvedMulti = territoryService.resolveTerritoryForCoordinates(7.15, 80.15);
        assertEquals("Multi", resolvedMulti.getTerritoryName());
    }

    @Test
    void resolveTerritoryForCoordinates_excludesInactiveAndLegacyBoundingBoxData() {
        Territory inactiveValid = territory(1L, "Inactive", SQUARE_ONE, false);
        Territory activeBoundingBox = territory(
                2L,
                "LegacyBox",
                "{\"minLat\":6.80,\"maxLat\":7.00,\"minLon\":79.80,\"maxLon\":80.00}",
                true
        );

        when(territoryRepository.findAll()).thenReturn(List.of(inactiveValid, activeBoundingBox));

        assertThrows(ResourceNotFoundException.class,
                () -> territoryService.resolveTerritoryForCoordinates(6.90, 79.85));
    }

    @Test
    void resolveTerritoryForCoordinates_throwsConflictWhenMultipleActiveTerritoriesMatch() {
        Territory first = territory(1L, "First", SQUARE_ONE, true);
        Territory second = territory(2L, "Second", OVERLAPPING_SQUARE, true);

        when(territoryRepository.findAll()).thenReturn(List.of(first, second));

        assertThrows(ConflictException.class,
                () -> territoryService.resolveTerritoryForCoordinates(6.90, 79.87));
    }

    @Test
    void deleteTerritory_blocksWhenReferencedAndAllowsWhenUnreferenced() {
        when(territoryRepository.existsById(1L)).thenReturn(true);
        when(issueRepository.existsByTerritory_TerritoryId(1L)).thenReturn(true);
        when(departmentRepository.existsByTerritory_TerritoryId(1L)).thenReturn(false);
        when(userRepository.existsByTerritoryId(1L)).thenReturn(false);
        when(territoryRepository.existsByParentTerritory_TerritoryId(1L)).thenReturn(false);

        ConflictException ex = assertThrows(ConflictException.class, () -> territoryService.deleteTerritory(1L));
        assertTrue(ex.getMessage().contains("issues"));
        verify(territoryRepository, never()).deleteById(1L);

        when(territoryRepository.existsById(2L)).thenReturn(true);
        when(issueRepository.existsByTerritory_TerritoryId(2L)).thenReturn(false);
        when(departmentRepository.existsByTerritory_TerritoryId(2L)).thenReturn(false);
        when(userRepository.existsByTerritoryId(2L)).thenReturn(false);
        when(territoryRepository.existsByParentTerritory_TerritoryId(2L)).thenReturn(false);

        territoryService.deleteTerritory(2L);
        verify(territoryRepository).deleteById(2L);
    }

    @Test
    void updateTerritory_preservesLegacyBoundaryOnNameOnlyEdit_andRejectsActivatingLegacyBoundary() {
        String legacyBox = "{\"minLat\":6.80,\"maxLat\":7.00,\"minLon\":79.80,\"maxLon\":80.00}";
        Territory existingLegacy = territory(3L, "Legacy Zone", legacyBox, false);

        when(territoryRepository.findById(3L)).thenReturn(Optional.of(existingLegacy));
        when(territoryRepository.findByTerritoryNameIgnoreCase("Legacy Zone Renamed")).thenReturn(List.of());
        when(territoryRepository.save(any(Territory.class))).thenAnswer(inv -> inv.getArgument(0));

        TerritoryRequest nameOnly = new TerritoryRequest();
        nameOnly.setTerritoryName("Legacy Zone Renamed");
        nameOnly.setTerritoryType("DISTRICT");
        nameOnly.setIsActive(false);

        TerritoryResponse updated = territoryService.updateTerritory(3L, nameOnly);
        assertEquals("Legacy Zone Renamed", updated.getTerritoryName());
        assertEquals(legacyBox, updated.getBoundaryGeometry());

        TerritoryRequest activateLegacy = new TerritoryRequest();
        activateLegacy.setTerritoryName("Legacy Zone Renamed");
        activateLegacy.setTerritoryType("DISTRICT");
        activateLegacy.setIsActive(true);
        assertThrows(IllegalArgumentException.class, () -> territoryService.updateTerritory(3L, activateLegacy));
    }

    @Test
    void updateTerritory_clearBoundaryFlagClearsOnlyWhenExplicitAndInactive() {
        Territory existing = territory(4L, "Zone Four", SQUARE_ONE, false);
        when(territoryRepository.findById(4L)).thenReturn(Optional.of(existing));
        when(territoryRepository.findByTerritoryNameIgnoreCase("Zone Four")).thenReturn(List.of(existing));
        when(territoryRepository.save(any(Territory.class))).thenAnswer(inv -> inv.getArgument(0));

        TerritoryRequest clearReq = new TerritoryRequest();
        clearReq.setTerritoryName("Zone Four");
        clearReq.setTerritoryType("CUSTOM");
        clearReq.setClearBoundary(true);
        clearReq.setIsActive(false);

        TerritoryResponse cleared = territoryService.updateTerritory(4L, clearReq);
        assertEquals(null, cleared.getBoundaryGeometry());

        TerritoryRequest conflicting = new TerritoryRequest();
        conflicting.setTerritoryName("Zone Four");
        conflicting.setTerritoryType("CUSTOM");
        conflicting.setClearBoundary(true);
        conflicting.setBoundaryGeometry(SQUARE_ONE);
        assertThrows(IllegalArgumentException.class, () -> territoryService.updateTerritory(4L, conflicting));
    }

    @Test
    void getAllTerritories_returnsActiveSummariesWithoutGeometry_whileAdminGetsAllWithGeometry() {
        Territory active = territory(1L, "Active Zone", SQUARE_ONE, true);
        Territory draft = territory(2L, "Draft Zone", TOUCHING_SQUARE, false);
        when(territoryRepository.findAll()).thenReturn(List.of(active, draft));

        List<TerritoryResponse> publicList = territoryService.getAllTerritories();
        assertEquals(1, publicList.size());
        assertEquals("Active Zone", publicList.get(0).getTerritoryName());
        assertEquals(null, publicList.get(0).getBoundaryGeometry());

        List<TerritoryResponse> adminList = territoryService.getAllTerritoriesForAdmin();
        assertEquals(2, adminList.size());
        assertEquals(SQUARE_ONE, adminList.get(0).getBoundaryGeometry());
        assertEquals(TOUCHING_SQUARE, adminList.get(1).getBoundaryGeometry());
    }

    @Test
    void lookupTerritoryByCoordinates_returnsSummaryWithoutBoundaryGeometry() {
        Territory active = territory(1L, "Colombo Central", SQUARE_ONE, true);
        when(territoryRepository.findAll()).thenReturn(List.of(active));

        TerritoryResponse response = territoryService.lookupTerritoryByCoordinates(6.90, 79.85);

        assertEquals(1L, response.getTerritoryId());
        assertEquals("Colombo Central", response.getTerritoryName());
        assertTrue(response.getIsActive());
        assertEquals(null, response.getBoundaryGeometry());
    }

    private Territory territory(Long id, String name, String boundaryGeometry, boolean active) {
        Territory territory = new Territory();
        territory.setTerritoryId(id);
        territory.setTerritoryName(name);
        territory.setTerritoryType("CUSTOM");
        territory.setBoundaryGeometry(boundaryGeometry);
        territory.setIsActive(active);
        return territory;
    }
}
