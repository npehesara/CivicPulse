import React, { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import '@geoman-io/leaflet-geoman-free';
import '@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css';
import { Code2, Trash2 } from 'lucide-react';
import {
  formatGeoJsonPreview,
  parseValidGeoJsonGeometry,
  type SupportedGeoJsonGeometry,
} from './geoJsonUtils';

interface TerritoryBoundaryMapProps {
  value: string | null;
  onChange: (nextGeoJson: string | null) => void;
  disabled?: boolean;
}

const DEFAULT_CENTER: L.LatLngExpression = [7.8731, 80.7718];
const DEFAULT_ZOOM = 7;

const EDIT_EVENTS = [
  'pm:edit',
  'pm:dragend',
  'pm:vertexadded',
  'pm:vertexremoved',
  'pm:markerdragend',
] as const;

function extractGeoJsonFromFeatureGroup(
  group: L.FeatureGroup
): SupportedGeoJsonGeometry | null {
  const polygonCoordinates: number[][][][] = [];

  group.eachLayer((layer) => {
    const maybeGeoJsonLayer = layer as L.Layer & {
      toGeoJSON?: () => { geometry?: { type?: string; coordinates?: unknown } };
    };
    if (typeof maybeGeoJsonLayer.toGeoJSON !== 'function') {
      return;
    }
    const feature = maybeGeoJsonLayer.toGeoJSON();
    const geom = feature?.geometry;
    if (!geom) return;

    if (geom.type === 'Polygon' && Array.isArray(geom.coordinates)) {
      polygonCoordinates.push(geom.coordinates as number[][][]);
    } else if (geom.type === 'MultiPolygon' && Array.isArray(geom.coordinates)) {
      for (const poly of geom.coordinates as number[][][][]) {
        polygonCoordinates.push(poly);
      }
    }
  });

  if (polygonCoordinates.length === 0) {
    return null;
  }
  if (polygonCoordinates.length === 1) {
    return {
      type: 'Polygon',
      coordinates: polygonCoordinates[0],
    };
  }
  return {
    type: 'MultiPolygon',
    coordinates: polygonCoordinates,
  };
}

export const TerritoryBoundaryMap: React.FC<TerritoryBoundaryMapProps> = ({
  value,
  onChange,
  disabled = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const drawnItemsRef = useRef<L.FeatureGroup | null>(null);
  const lastEmittedRef = useRef<string | null>(value);
  const onChangeRef = useRef(onChange);

  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const emitCurrentGeometry = useCallback(() => {
    const drawnItems = drawnItemsRef.current;
    if (!drawnItems) return;
    const geometry = extractGeoJsonFromFeatureGroup(drawnItems);
    const serialized = geometry ? JSON.stringify(geometry) : null;
    lastEmittedRef.current = serialized;
    onChangeRef.current(serialized);
  }, []);

  const detachLayerEditListeners = useCallback(
    (layer: L.Layer) => {
      for (const evt of EDIT_EVENTS) {
        layer.off(evt, emitCurrentGeometry);
      }
    },
    [emitCurrentGeometry]
  );

  const attachLayerEditListeners = useCallback(
    (layer: L.Layer) => {
      detachLayerEditListeners(layer);
      for (const evt of EDIT_EVENTS) {
        layer.on(evt, emitCurrentGeometry);
      }
    },
    [detachLayerEditListeners, emitCurrentGeometry]
  );

  const clearDrawnLayers = useCallback(() => {
    const drawnItems = drawnItemsRef.current;
    if (!drawnItems) return;
    drawnItems.eachLayer((layer) => {
      detachLayerEditListeners(layer);
    });
    drawnItems.clearLayers();
  }, [detachLayerEditListeners]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) {
      return;
    }

    const map = L.map(container, {
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      worldCopyJump: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const drawnItems = L.featureGroup().addTo(map);
    mapRef.current = map;
    drawnItemsRef.current = drawnItems;

    map.pm.setGlobalOptions({
      layerGroup: drawnItems,
      allowSelfIntersection: false,
      snappable: true,
      snapDistance: 15,
    });

    map.pm.addControls({
      position: 'topleft',
      drawMarker: false,
      drawCircleMarker: false,
      drawPolyline: false,
      drawRectangle: false,
      drawCircle: false,
      drawText: false,
      cutPolygon: false,
      rotateMode: false,
      drawPolygon: true,
      editMode: true,
      dragMode: true,
      removalMode: true,
    });

    const handlePmCreate = (event: { layer: L.Layer }) => {
      const createdLayer = event.layer;
      drawnItems.addLayer(createdLayer);
      attachLayerEditListeners(createdLayer);
      emitCurrentGeometry();
    };

    const handlePmRemove = (event: { layer: L.Layer }) => {
      detachLayerEditListeners(event.layer);
      drawnItems.removeLayer(event.layer);
      emitCurrentGeometry();
    };

    map.on('pm:create', handlePmCreate);
    map.on('pm:remove', handlePmRemove);

    // Load initial GeoJSON if valid
    const initialGeometry = parseValidGeoJsonGeometry(lastEmittedRef.current);
    if (initialGeometry) {
      const geoLayer = L.geoJSON(initialGeometry, {
        style: {
          color: '#2563eb',
          weight: 2,
          fillColor: '#3b82f6',
          fillOpacity: 0.2,
        },
      });
      geoLayer.eachLayer((child) => {
        drawnItems.addLayer(child);
        attachLayerEditListeners(child);
      });
      const bounds = drawnItems.getBounds();
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [24, 24], maxZoom: 14 });
      }
    }

    // Ensure Leaflet recalculates size inside modal animation
    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      window.clearTimeout(resizeTimer);
      map.off('pm:create', handlePmCreate);
      map.off('pm:remove', handlePmRemove);
      clearDrawnLayers();
      map.remove();
      mapRef.current = null;
      drawnItemsRef.current = null;
    };
  }, [attachLayerEditListeners, clearDrawnLayers, detachLayerEditListeners, emitCurrentGeometry]);

  // Sync external clears/resets into Leaflet
  useEffect(() => {
    const map = mapRef.current;
    const drawnItems = drawnItemsRef.current;
    if (!map || !drawnItems) return;

    if (value === lastEmittedRef.current) {
      return;
    }

    lastEmittedRef.current = value;
    clearDrawnLayers();

    const parsed = parseValidGeoJsonGeometry(value);
    if (parsed) {
      const geoLayer = L.geoJSON(parsed, {
        style: {
          color: '#2563eb',
          weight: 2,
          fillColor: '#3b82f6',
          fillOpacity: 0.2,
        },
      });
      geoLayer.eachLayer((child) => {
        drawnItems.addLayer(child);
        attachLayerEditListeners(child);
      });
      const bounds = drawnItems.getBounds();
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [24, 24], maxZoom: 14 });
      }
    }
  }, [value, attachLayerEditListeners, clearDrawnLayers]);

  // Toggle Geoman controls when disabled changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (disabled) {
      map.pm.disableDraw();
      map.pm.disableGlobalEditMode();
      map.pm.disableGlobalDragMode();
      map.pm.disableGlobalRemovalMode();
    }
  }, [disabled]);

  const handleClearBoundary = () => {
    if (disabled) return;
    clearDrawnLayers();
    lastEmittedRef.current = null;
    onChange(null);
  };

  const hasBoundary = Boolean(parseValidGeoJsonGeometry(value));

  return (
    <div className="territory-map-wrapper">
      <div className="territory-map-toolbar">
        <span className="detail-muted">
          Use the polygon tool on the top-left to draw, edit vertices, or delete boundaries.
        </span>
        <div className="action-group">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setShowPreview((prev) => !prev)}
          >
            <Code2 size={14} aria-hidden="true" />
            <span>{showPreview ? 'Hide GeoJSON' : 'Preview GeoJSON'}</span>
          </button>
          <button
            type="button"
            className="btn-secondary btn-danger-outline"
            onClick={handleClearBoundary}
            disabled={disabled || !hasBoundary}
          >
            <Trash2 size={14} aria-hidden="true" />
            <span>Clear Boundary</span>
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        className="territory-map-canvas"
        aria-label="Interactive territory boundary map"
      />

      {showPreview && (
        <div className="geojson-preview-box">
          <div className="geojson-preview-header">
            <span>GeoJSON Preview ([longitude, latitude])</span>
            <span className="detail-muted">
              {hasBoundary ? 'Valid Polygon/MultiPolygon structure' : 'No boundary drawn'}
            </span>
          </div>
          <pre className="geojson-preview-code">
            {hasBoundary ? formatGeoJsonPreview(value) : '// Draw a polygon on the map to preview GeoJSON'}
          </pre>
        </div>
      )}
    </div>
  );
};
