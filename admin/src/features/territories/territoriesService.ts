import { apiClient } from '../../services/apiClient';
import { getAccessToken, isDevPreviewActive } from '../auth/authService';
import type { TerritoryItem, TerritoryPayload } from '../../types/territories';

const shouldUseDevMock = () => !getAccessToken() && isDevPreviewActive();

// In-memory only sample hierarchy for offline Dev Preview Mode (never persisted to localStorage)
let mockTerritories: TerritoryItem[] = [
  {
    territoryId: 100,
    territoryName: 'Western Province',
    territoryType: 'PROVINCE',
    parentTerritoryId: null,
    parentTerritoryName: null,
    boundaryGeometry: null,
    createdAt: '2026-09-01T10:00:00',
  },
  {
    territoryId: 101,
    territoryName: 'Central Province',
    territoryType: 'PROVINCE',
    parentTerritoryId: null,
    parentTerritoryName: null,
    boundaryGeometry: null,
    createdAt: '2026-09-01T10:00:00',
  },
  {
    territoryId: 102,
    territoryName: 'Southern Province',
    territoryType: 'PROVINCE',
    parentTerritoryId: null,
    parentTerritoryName: null,
    boundaryGeometry: null,
    createdAt: '2026-09-01T10:00:00',
  },
  {
    territoryId: 1,
    territoryName: 'Colombo',
    territoryType: 'DISTRICT',
    parentTerritoryId: 100,
    parentTerritoryName: 'Western Province',
    boundaryGeometry: null,
    createdAt: '2026-09-01T10:05:00',
  },
  {
    territoryId: 2,
    territoryName: 'Gampaha',
    territoryType: 'DISTRICT',
    parentTerritoryId: 100,
    parentTerritoryName: 'Western Province',
    boundaryGeometry: null,
    createdAt: '2026-09-01T10:05:00',
  },
  {
    territoryId: 3,
    territoryName: 'Kalutara',
    territoryType: 'DISTRICT',
    parentTerritoryId: 100,
    parentTerritoryName: 'Western Province',
    boundaryGeometry: null,
    createdAt: '2026-09-01T10:05:00',
  },
  {
    territoryId: 4,
    territoryName: 'Kandy',
    territoryType: 'DISTRICT',
    parentTerritoryId: 101,
    parentTerritoryName: 'Central Province',
    boundaryGeometry: null,
    createdAt: '2026-09-01T10:05:00',
  },
  {
    territoryId: 5,
    territoryName: 'Matale',
    territoryType: 'DISTRICT',
    parentTerritoryId: 101,
    parentTerritoryName: 'Central Province',
    boundaryGeometry: null,
    createdAt: '2026-09-01T10:05:00',
  },
  {
    territoryId: 7,
    territoryName: 'Galle',
    territoryType: 'DISTRICT',
    parentTerritoryId: 102,
    parentTerritoryName: 'Southern Province',
    boundaryGeometry: null,
    createdAt: '2026-09-01T10:05:00',
  },
  {
    territoryId: 8,
    territoryName: 'Matara',
    territoryType: 'DISTRICT',
    parentTerritoryId: 102,
    parentTerritoryName: 'Southern Province',
    boundaryGeometry: null,
    createdAt: '2026-09-01T10:05:00',
  },
];

let nextMockTerritoryId = 200;

export const fetchTerritories = async (): Promise<TerritoryItem[]> => {
  if (shouldUseDevMock()) {
    return [...mockTerritories];
  }
  return (await apiClient('/api/territories')) as TerritoryItem[];
};

export const createTerritory = async (payload: TerritoryPayload): Promise<TerritoryItem> => {
  if (shouldUseDevMock()) {
    const parent =
      payload.parentTerritoryId !== null
        ? mockTerritories.find((t) => t.territoryId === payload.parentTerritoryId) ?? null
        : null;
    const created: TerritoryItem = {
      territoryId: nextMockTerritoryId++,
      territoryName: payload.territoryName.trim(),
      territoryType: payload.territoryType,
      parentTerritoryId: parent ? parent.territoryId : null,
      parentTerritoryName: parent ? parent.territoryName : null,
      boundaryGeometry: payload.boundaryGeometry,
      createdAt: new Date().toISOString(),
    };
    mockTerritories = [...mockTerritories, created];
    return created;
  }

  return (await apiClient('/api/territories', {
    method: 'POST',
    body: JSON.stringify(payload),
  })) as TerritoryItem;
};

export const updateTerritory = async (
  territoryId: number,
  payload: TerritoryPayload
): Promise<TerritoryItem> => {
  if (shouldUseDevMock()) {
    const existing = mockTerritories.find((t) => t.territoryId === territoryId);
    const parent =
      payload.parentTerritoryId !== null
        ? mockTerritories.find((t) => t.territoryId === payload.parentTerritoryId) ?? null
        : null;
    const updated: TerritoryItem = {
      territoryId,
      territoryName: payload.territoryName.trim(),
      territoryType: payload.territoryType,
      parentTerritoryId: parent ? parent.territoryId : null,
      parentTerritoryName: parent ? parent.territoryName : null,
      boundaryGeometry: payload.boundaryGeometry,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };
    mockTerritories = mockTerritories.map((t) =>
      t.territoryId === territoryId ? updated : t
    );
    return updated;
  }

  return (await apiClient(`/api/territories/${territoryId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })) as TerritoryItem;
};

export const deleteTerritory = async (territoryId: number): Promise<void> => {
  if (shouldUseDevMock()) {
    const hasChildren = mockTerritories.some(
      (t) => t.parentTerritoryId === territoryId
    );
    if (hasChildren) {
      throw new Error(
        'Cannot delete this province because it still contains districts.'
      );
    }
    mockTerritories = mockTerritories.filter((t) => t.territoryId !== territoryId);
    return;
  }

  await apiClient(`/api/territories/${territoryId}`, {
    method: 'DELETE',
  });
};
