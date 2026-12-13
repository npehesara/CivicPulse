export type BoundaryStatus = 'valid' | 'missing' | 'legacy_or_invalid';

export interface GeoJsonPolygonGeometry {
  type: 'Polygon';
  coordinates: number[][][];
}

export interface GeoJsonMultiPolygonGeometry {
  type: 'MultiPolygon';
  coordinates: number[][][][];
}

export type SupportedGeoJsonGeometry = GeoJsonPolygonGeometry | GeoJsonMultiPolygonGeometry;

function computeSignedRingArea(ring: number[][]): number {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[i + 1];
    sum += x1 * y2 - x2 * y1;
  }
  return sum / 2;
}

function cross(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number
): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function onSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): boolean {
  return (
    px >= Math.min(ax, bx) - 1e-12 &&
    px <= Math.max(ax, bx) + 1e-12 &&
    py >= Math.min(ay, by) - 1e-12 &&
    py <= Math.max(ay, by) + 1e-12
  );
}

function segmentsIntersect(
  a: number[],
  b: number[],
  c: number[],
  d: number[]
): boolean {
  const [ax, ay] = a;
  const [bx, by] = b;
  const [cx, cy] = c;
  const [dx, dy] = d;

  const d1 = cross(cx, cy, dx, dy, ax, ay);
  const d2 = cross(cx, cy, dx, dy, bx, by);
  const d3 = cross(ax, ay, bx, by, cx, cy);
  const d4 = cross(ax, ay, bx, by, dx, dy);

  if (
    ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
    ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
  ) {
    return true;
  }
  if (Math.abs(d1) <= 1e-12 && onSegment(ax, ay, cx, cy, dx, dy)) return true;
  if (Math.abs(d2) <= 1e-12 && onSegment(bx, by, cx, cy, dx, dy)) return true;
  if (Math.abs(d3) <= 1e-12 && onSegment(cx, cy, ax, ay, bx, by)) return true;
  if (Math.abs(d4) <= 1e-12 && onSegment(dx, dy, ax, ay, bx, by)) return true;
  return false;
}

function hasSelfIntersection(ring: number[][]): boolean {
  const segmentCount = ring.length - 1;
  for (let i = 0; i < segmentCount; i++) {
    for (let j = i + 2; j < segmentCount; j++) {
      // First and last segments share the closing vertex
      if (i === 0 && j === segmentCount - 1) {
        continue;
      }
      if (segmentsIntersect(ring[i], ring[i + 1], ring[j], ring[j + 1])) {
        return true;
      }
    }
  }
  return false;
}

function isValidRing(ring: unknown): ring is number[][] {
  if (!Array.isArray(ring) || ring.length < 4) {
    return false;
  }
  for (const pos of ring) {
    if (!Array.isArray(pos) || pos.length < 2) {
      return false;
    }
    const [lon, lat] = pos;
    if (
      typeof lon !== 'number' ||
      typeof lat !== 'number' ||
      !Number.isFinite(lon) ||
      !Number.isFinite(lat) ||
      lon < -180 ||
      lon > 180 ||
      lat < -90 ||
      lat > 90
    ) {
      return false;
    }
  }
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    return false;
  }
  if (Math.abs(computeSignedRingArea(ring)) <= 1e-12) {
    return false;
  }
  if (hasSelfIntersection(ring)) {
    return false;
  }
  return true;
}

function isValidPolygonCoordinates(rings: unknown): rings is number[][][] {
  if (!Array.isArray(rings) || rings.length === 0) {
    return false;
  }
  return rings.every((ring) => isValidRing(ring));
}

export function parseValidGeoJsonGeometry(
  raw: string | null | undefined
): SupportedGeoJsonGeometry | null {
  if (!raw || !raw.trim()) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    const candidate = parsed as { type?: unknown; coordinates?: unknown };
    if (candidate.type === 'Polygon' && isValidPolygonCoordinates(candidate.coordinates)) {
      return {
        type: 'Polygon',
        coordinates: candidate.coordinates,
      };
    }
    if (
      candidate.type === 'MultiPolygon' &&
      Array.isArray(candidate.coordinates) &&
      candidate.coordinates.length > 0 &&
      candidate.coordinates.every((poly) => isValidPolygonCoordinates(poly))
    ) {
      return {
        type: 'MultiPolygon',
        coordinates: candidate.coordinates as number[][][][],
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function classifyBoundary(raw: string | null | undefined): BoundaryStatus {
  if (!raw || !raw.trim()) {
    return 'missing';
  }
  return parseValidGeoJsonGeometry(raw) ? 'valid' : 'legacy_or_invalid';
}

export function isLegacyBoundingBoxJson(raw: string | null | undefined): boolean {
  if (!raw || !raw.trim()) {
    return false;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return false;
    }
    const obj = parsed as Record<string, unknown>;
    return (
      typeof obj.minLat === 'number' &&
      typeof obj.maxLat === 'number' &&
      typeof obj.minLon === 'number' &&
      typeof obj.maxLon === 'number'
    );
  } catch {
    return false;
  }
}

export function formatGeoJsonPreview(raw: string | null | undefined): string {
  if (!raw || !raw.trim()) {
    return '';
  }
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}
