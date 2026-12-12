package civicpulse_backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LinearRing;
import org.locationtech.jts.geom.MultiPolygon;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.Polygon;
import org.locationtech.jts.geom.PrecisionModel;
import org.locationtech.jts.operation.valid.IsValidOp;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

/**
 * Validates GeoJSON Polygon and MultiPolygon geometries using JTS (SRID 4326)
 * and provides exact spatial containment and area-overlap checks.
 */
@Component
public class GeoJsonPolygonValidator {

    private static final int WGS84_SRID = 4326;
    private final GeometryFactory geometryFactory = new GeometryFactory(new PrecisionModel(), WGS84_SRID);
    private final ObjectMapper objectMapper = new ObjectMapper();

    /**
     * Parses and strictly validates a GeoJSON Polygon or MultiPolygon string.
     *
     * @throws IllegalArgumentException if JSON, geometry type, coordinate order/ranges,
     *                                  ring closure, topology, or area are invalid
     */
    public Geometry parseAndValidate(String rawGeoJson) {
        if (rawGeoJson == null || rawGeoJson.isBlank()) {
            throw new IllegalArgumentException("Boundary geometry cannot be blank");
        }

        JsonNode root;
        try {
            root = objectMapper.readTree(rawGeoJson);
        } catch (Exception ex) {
            throw new IllegalArgumentException("Boundary geometry must be valid JSON");
        }

        if (root == null || !root.isObject()) {
            throw new IllegalArgumentException("Boundary geometry must be a GeoJSON object");
        }

        JsonNode typeNode = root.get("type");
        if (typeNode == null || !typeNode.isTextual()) {
            throw new IllegalArgumentException("GeoJSON geometry must include a 'type' field");
        }

        String type = typeNode.asText();
        JsonNode coordsNode = root.get("coordinates");
        if (coordsNode == null || !coordsNode.isArray() || coordsNode.isEmpty()) {
            throw new IllegalArgumentException("GeoJSON geometry must include non-empty 'coordinates'");
        }

        Geometry geometry;
        if ("Polygon".equals(type)) {
            geometry = parsePolygon(coordsNode);
        } else if ("MultiPolygon".equals(type)) {
            geometry = parseMultiPolygon(coordsNode);
        } else {
            throw new IllegalArgumentException(
                    "Unsupported GeoJSON geometry type '" + type + "'. Only Polygon and MultiPolygon are supported");
        }

        IsValidOp validOp = new IsValidOp(geometry);
        if (!validOp.isValid()) {
            String reason = validOp.getValidationError() != null
                    ? validOp.getValidationError().getMessage()
                    : "invalid topology";
            throw new IllegalArgumentException("Invalid polygon topology: " + reason);
        }

        if (geometry.getArea() <= 0.0) {
            throw new IllegalArgumentException("Polygon must have a non-zero area");
        }

        return geometry;
    }

    /**
     * Attempts to parse a stored GeoJSON string into a valid Polygon/MultiPolygon for lookup.
     * Returns null if the stored value is legacy/non-GeoJSON or invalid.
     */
    public Geometry tryParseValidGeoJson(String rawGeoJson) {
        if (rawGeoJson == null || rawGeoJson.isBlank()) {
            return null;
        }
        try {
            return parseAndValidate(rawGeoJson);
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    /**
     * Returns true if two geometries share 2D interior area (actual overlap),
     * while returning false if their boundaries merely touch at a point or shared edge.
     */
    public boolean hasAreaOverlap(Geometry a, Geometry b) {
        if (a == null || b == null) {
            return false;
        }
        if (!a.getEnvelopeInternal().intersects(b.getEnvelopeInternal())) {
            return false;
        }
        return a.relate(b, "2********");
    }

    /**
     * Returns true if the given WGS84 coordinate lies inside or on the boundary
     * of the geometry (respecting polygon holes).
     */
    public boolean coversPoint(Geometry geometry, double latitude, double longitude) {
        if (geometry == null) {
            return false;
        }
        Point point = geometryFactory.createPoint(new Coordinate(longitude, latitude));
        return geometry.covers(point);
    }

    private Polygon parsePolygon(JsonNode ringsNode) {
        if (!ringsNode.isArray() || ringsNode.isEmpty()) {
            throw new IllegalArgumentException("Polygon coordinates must contain at least an outer ring");
        }

        LinearRing shell = parseLinearRing(ringsNode.get(0));
        LinearRing[] holes = new LinearRing[ringsNode.size() - 1];
        for (int i = 1; i < ringsNode.size(); i++) {
            holes[i - 1] = parseLinearRing(ringsNode.get(i));
        }

        return geometryFactory.createPolygon(shell, holes);
    }

    private MultiPolygon parseMultiPolygon(JsonNode polygonsNode) {
        if (!polygonsNode.isArray() || polygonsNode.isEmpty()) {
            throw new IllegalArgumentException("MultiPolygon coordinates must contain at least one polygon");
        }

        Polygon[] polygons = new Polygon[polygonsNode.size()];
        for (int i = 0; i < polygonsNode.size(); i++) {
            polygons[i] = parsePolygon(polygonsNode.get(i));
        }

        return geometryFactory.createMultiPolygon(polygons);
    }

    private LinearRing parseLinearRing(JsonNode ringNode) {
        if (ringNode == null || !ringNode.isArray() || ringNode.size() < 4) {
            throw new IllegalArgumentException("Each polygon ring must contain at least 4 coordinate positions");
        }

        List<Coordinate> coords = new ArrayList<>(ringNode.size());
        for (int i = 0; i < ringNode.size(); i++) {
            JsonNode pos = ringNode.get(i);
            if (pos == null || !pos.isArray() || pos.size() < 2) {
                throw new IllegalArgumentException("Each coordinate position must be [longitude, latitude]");
            }
            JsonNode lonNode = pos.get(0);
            JsonNode latNode = pos.get(1);
            if (lonNode == null || latNode == null || !lonNode.isNumber() || !latNode.isNumber()) {
                throw new IllegalArgumentException("Coordinate values must be numeric [longitude, latitude]");
            }

            double lon = lonNode.asDouble();
            double lat = latNode.asDouble();
            if (!Double.isFinite(lon) || !Double.isFinite(lat)) {
                throw new IllegalArgumentException("Coordinates must be finite numbers");
            }
            if (lon < -180.0 || lon > 180.0) {
                throw new IllegalArgumentException("Longitude must be between -180 and 180");
            }
            if (lat < -90.0 || lat > 90.0) {
                throw new IllegalArgumentException("Latitude must be between -90 and 90");
            }

            coords.add(new Coordinate(lon, lat));
        }

        Coordinate first = coords.get(0);
        Coordinate last = coords.get(coords.size() - 1);
        if (Double.compare(first.x, last.x) != 0 || Double.compare(first.y, last.y) != 0) {
            throw new IllegalArgumentException("Polygon ring must be closed (first and last coordinates must match)");
        }

        return geometryFactory.createLinearRing(coords.toArray(new Coordinate[0]));
    }
}
