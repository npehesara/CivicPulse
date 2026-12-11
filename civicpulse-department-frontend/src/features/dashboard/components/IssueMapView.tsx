import React, { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ExternalLink, MapPin } from 'lucide-react';
import type { IssueResponse, ModerationStatus } from '../types';
import { getWorkflowStageMeta, mapBackendStatusToStage } from '../statusWorkflow';
import { escapeHtml, formatShortDate } from '../utils';

interface IssueMapViewProps {
  issues?: IssueResponse[];
  moderationMap?: Record<number, ModerationStatus>;
  selectedIssueId?: number | null;
  onSelectIssue?: (issue: IssueResponse) => void;
  pickerCoordinates?: { latitude: number | null; longitude: number | null };
  onPickCoordinates?: (lat: number, lng: number) => void;
  height?: string;
  emptyMessage?: string;
}

const DEFAULT_CENTER: [number, number] = [7.8731, 80.7718]; // Sri Lanka center fallback

const STAGE_COLOR: Record<string, string> = {
  PENDING: '#d97706',
  IDENTIFYING: '#2563eb',
  SOLVING: '#7c3aed',
  DONE: '#059669',
};

const createMarkerIcon = (color: string, isSelected: boolean, isRejected: boolean) => {
  const ring = isRejected
    ? 'box-shadow: 0 0 0 3px #dc2626, 0 4px 10px rgba(15,23,42,0.35);'
    : isSelected
      ? 'box-shadow: 0 0 0 4px rgba(15,118,110,0.35), 0 4px 12px rgba(15,23,42,0.4);'
      : 'box-shadow: 0 3px 8px rgba(15,23,42,0.32);';

  const size = isSelected ? 22 : 16;

  return L.divIcon({
    className: 'civic-map-pin-wrapper',
    html: `<span style="
      display:block;
      width:${size}px;
      height:${size}px;
      border-radius:9999px;
      background:${color};
      border:2.5px solid #ffffff;
      ${ring}
    "></span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
};

export const IssueMapView: React.FC<IssueMapViewProps> = ({
  issues = [],
  moderationMap = {},
  selectedIssueId = null,
  onSelectIssue,
  pickerCoordinates,
  onPickCoordinates,
  height = '420px',
  emptyMessage = 'No geo-coordinates recorded for the current reports.',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const mappableIssues = useMemo(
    () =>
      issues.filter(
        (item) =>
          typeof item.latitude === 'number' &&
          Number.isFinite(item.latitude) &&
          typeof item.longitude === 'number' &&
          Number.isFinite(item.longitude)
      ),
    [issues]
  );

  const singleIssue = mappableIssues.length === 1 && !onPickCoordinates ? mappableIssues[0] : null;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: DEFAULT_CENTER,
      zoom: 8,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    markersLayerRef.current = layerGroup;

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !onPickCoordinates) return;

    const handleClick = (e: L.LeafletMouseEvent) => {
      onPickCoordinates(
        Number(e.latlng.lat.toFixed(6)),
        Number(e.latlng.lng.toFixed(6))
      );
    };

    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
    };
  }, [onPickCoordinates]);

  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    if (onPickCoordinates) {
      const lat = pickerCoordinates?.latitude;
      const lng = pickerCoordinates?.longitude;
      if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
        const marker = L.marker([lat, lng], {
          icon: createMarkerIcon('#0f766e', true, false),
        }).addTo(layer);
        marker.bindPopup(
          `<div style="font-size:12px;"><strong>Department Location</strong><br/>${lat.toFixed(5)}, ${lng.toFixed(5)}</div>`
        );
        map.setView([lat, lng], 13);
      } else {
        map.setView(DEFAULT_CENTER, 7);
      }
      window.setTimeout(() => map.invalidateSize(), 80);
      return;
    }

    if (mappableIssues.length === 0) {
      map.setView(DEFAULT_CENTER, 7);
      window.setTimeout(() => map.invalidateSize(), 80);
      return;
    }

    const bounds = L.latLngBounds([]);

    mappableIssues.forEach((issue) => {
      const lat = issue.latitude as number;
      const lng = issue.longitude as number;
      const stageKey = mapBackendStatusToStage(issue.statusName);
      const stageMeta = getWorkflowStageMeta(stageKey);
      const modStatus = moderationMap[issue.issueId];
      const isRejected = modStatus === 'REJECTED';
      const color = isRejected ? '#dc2626' : STAGE_COLOR[stageKey] || '#0f766e';
      const isSelected = selectedIssueId === issue.issueId;

      const marker = L.marker([lat, lng], {
        icon: createMarkerIcon(color, isSelected, isRejected),
      }).addTo(layer);

      const safeTitle = escapeHtml(issue.title);
      const safeLoc = escapeHtml(
        issue.locationPoint || issue.territoryName || `${lat.toFixed(4)}, ${lng.toFixed(4)}`
      );
      const safeStage = escapeHtml(isRejected ? 'Rejected' : stageMeta.label);
      const safeDate = escapeHtml(formatShortDate(issue.createdAt));

      const popupEl = document.createElement('div');
      popupEl.className = 'civic-map-popup';
      popupEl.innerHTML = `
        <div class="civic-map-popup-title">${safeTitle}</div>
        <div class="civic-map-popup-meta">${safeStage} &middot; ${escapeHtml(issue.severity)} &middot; ${safeDate}</div>
        <div class="civic-map-popup-loc">${safeLoc}</div>
      `;

      if (onSelectIssue) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'civic-map-popup-btn';
        btn.textContent = 'Inspect Problem';
        btn.addEventListener('click', () => onSelectIssue(issue));
        popupEl.appendChild(btn);
      }

      marker.bindPopup(popupEl);
      if (isSelected) {
        marker.openPopup();
      }
      bounds.extend([lat, lng]);
    });

    if (mappableIssues.length === 1) {
      const only = mappableIssues[0];
      map.setView([only.latitude as number, only.longitude as number], 15);
    } else if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    }

    window.setTimeout(() => map.invalidateSize(), 80);
  }, [mappableIssues, moderationMap, selectedIssueId, onSelectIssue, onPickCoordinates, pickerCoordinates]);

  const hasValidCoordinates = onPickCoordinates
    ? true
    : mappableIssues.length > 0;

  return (
    <div className="map-card">
      <div className="map-frame" style={{ height }}>
        <div ref={containerRef} className="map-canvas" />
        {!hasValidCoordinates && (
          <div className="map-empty-overlay">
            <MapPin size={22} />
            <span>{emptyMessage}</span>
          </div>
        )}
      </div>

      {!onPickCoordinates && (
        <div className="map-legend">
          <div className="map-legend-items">
            <span className="legend-item">
              <span className="legend-dot" style={{ background: STAGE_COLOR.PENDING }} /> Pending
            </span>
            <span className="legend-item">
              <span className="legend-dot" style={{ background: STAGE_COLOR.IDENTIFYING }} /> Identifying
            </span>
            <span className="legend-item">
              <span className="legend-dot" style={{ background: STAGE_COLOR.SOLVING }} /> Solving
            </span>
            <span className="legend-item">
              <span className="legend-dot" style={{ background: STAGE_COLOR.DONE }} /> Done
            </span>
            <span className="legend-item">
              <span className="legend-dot" style={{ background: '#dc2626' }} /> Rejected
            </span>
          </div>

          {singleIssue && singleIssue.latitude !== null && singleIssue.longitude !== null && (
            <a
              href={`https://www.google.com/maps?q=${singleIssue.latitude},${singleIssue.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              className="map-external-link"
            >
              <span>Open in Google Maps</span>
              <ExternalLink size={13} />
            </a>
          )}
        </div>
      )}
    </div>
  );
};
