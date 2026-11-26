import { apiClient } from '../../services/apiClient';
import { getAccessToken, isDevPreviewActive } from '../auth/authService';
import type { TerritoryOption } from '../../types/complaints';
import type { DepartmentItem, DepartmentPayload } from '../../types/departments';

const shouldUseDevMock = () => !getAccessToken() && isDevPreviewActive();

const MOCK_TERRITORIES: TerritoryOption[] = [
  { territoryId: 1, territoryName: 'Colombo', territoryType: 'DISTRICT', parentTerritoryId: 100, parentTerritoryName: 'Western Province' },
  { territoryId: 2, territoryName: 'Gampaha', territoryType: 'DISTRICT', parentTerritoryId: 100, parentTerritoryName: 'Western Province' },
  { territoryId: 4, territoryName: 'Kandy', territoryType: 'DISTRICT', parentTerritoryId: 101, parentTerritoryName: 'Central Province' },
  { territoryId: 7, territoryName: 'Galle', territoryType: 'DISTRICT', parentTerritoryId: 102, parentTerritoryName: 'Southern Province' },
  { territoryId: 8, territoryName: 'Matara', territoryType: 'DISTRICT', parentTerritoryId: 102, parentTerritoryName: 'Southern Province' },
];

// In-memory only sample data for offline Dev Preview Mode (never saved to localStorage)
let mockDepartments: DepartmentItem[] = [
  {
    departmentId: 1,
    departmentName: 'Colombo Municipal Engineering',
    description: 'Handles streetlights, sidewalks, and municipal road maintenance.',
    contactNumber: '0112684290',
    email: 'engineering@cmc.gov.lk',
    territoryId: 1,
    territoryName: 'Colombo',
  },
  {
    departmentId: 2,
    departmentName: 'Road Development Authority',
    description: 'National highway and major arterial road construction and repairs.',
    contactNumber: '0112860860',
    email: 'info@rda.gov.lk',
    territoryId: 2,
    territoryName: 'Gampaha',
  },
  {
    departmentId: 3,
    departmentName: 'Kandy Solid Waste Unit',
    description: 'Public sanitation, waste collection, and recycling services.',
    contactNumber: '0812223456',
    email: 'waste@kandy.mc.gov.lk',
    territoryId: 4,
    territoryName: 'Kandy',
  },
  {
    departmentId: 4,
    departmentName: 'Southern Drainage Board',
    description: 'Stormwater drainage, canal clearing, and flood mitigation.',
    contactNumber: '0912234112',
    email: 'support@sdb.gov.lk',
    territoryId: 7,
    territoryName: 'Galle',
  },
];

let nextMockDepartmentId = 5;

export const fetchDepartmentTerritories = async (): Promise<TerritoryOption[]> => {
  if (shouldUseDevMock()) {
    return MOCK_TERRITORIES;
  }
  return (await apiClient('/api/territories')) as TerritoryOption[];
};

export const fetchDepartments = async (territoryId?: string): Promise<DepartmentItem[]> => {
  if (shouldUseDevMock()) {
    if (territoryId) {
      return mockDepartments.filter((d) => String(d.territoryId ?? '') === territoryId);
    }
    return [...mockDepartments];
  }

  const endpoint = territoryId
    ? `/api/departments?territoryId=${encodeURIComponent(territoryId)}`
    : '/api/departments';

  return (await apiClient(endpoint)) as DepartmentItem[];
};

export const createDepartment = async (payload: DepartmentPayload): Promise<DepartmentItem> => {
  if (shouldUseDevMock()) {
    const territory =
      MOCK_TERRITORIES.find((t) => t.territoryId === payload.territoryId) ?? null;
    const created: DepartmentItem = {
      departmentId: nextMockDepartmentId++,
      departmentName: payload.departmentName.trim(),
      description: payload.description,
      contactNumber: payload.contactNumber,
      email: payload.email,
      territoryId: territory?.territoryId ?? null,
      territoryName: territory?.territoryName ?? null,
    };
    mockDepartments = [created, ...mockDepartments];
    return created;
  }

  return (await apiClient('/api/departments', {
    method: 'POST',
    body: JSON.stringify(payload),
  })) as DepartmentItem;
};

export const updateDepartment = async (
  departmentId: number,
  payload: DepartmentPayload
): Promise<DepartmentItem> => {
  if (shouldUseDevMock()) {
    const territory =
      MOCK_TERRITORIES.find((t) => t.territoryId === payload.territoryId) ?? null;
    const updated: DepartmentItem = {
      departmentId,
      departmentName: payload.departmentName.trim(),
      description: payload.description,
      contactNumber: payload.contactNumber,
      email: payload.email,
      territoryId: territory?.territoryId ?? null,
      territoryName: territory?.territoryName ?? null,
    };
    mockDepartments = mockDepartments.map((d) =>
      d.departmentId === departmentId ? updated : d
    );
    return updated;
  }

  return (await apiClient(`/api/departments/${departmentId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })) as DepartmentItem;
};

export const deleteDepartment = async (departmentId: number): Promise<void> => {
  if (shouldUseDevMock()) {
    mockDepartments = mockDepartments.filter((d) => d.departmentId !== departmentId);
    return;
  }

  await apiClient(`/api/departments/${departmentId}`, {
    method: 'DELETE',
  });
};
