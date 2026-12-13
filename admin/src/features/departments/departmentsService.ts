import { apiClient } from '../../services/apiClient';
import type { TerritoryOption } from '../../types/complaints';
import type { DepartmentItem, DepartmentPayload } from '../../types/departments';

export const fetchDepartmentTerritories = async (): Promise<TerritoryOption[]> => {
  return (await apiClient('/api/territories/admin')) as TerritoryOption[];
};

export const fetchDepartments = async (territoryId?: string): Promise<DepartmentItem[]> => {
  const endpoint = territoryId
    ? `/api/departments?territoryId=${encodeURIComponent(territoryId)}`
    : '/api/departments';

  return (await apiClient(endpoint)) as DepartmentItem[];
};

export const createDepartment = async (payload: DepartmentPayload): Promise<DepartmentItem> => {
  return (await apiClient('/api/departments', {
    method: 'POST',
    body: JSON.stringify(payload),
  })) as DepartmentItem;
};

export const updateDepartment = async (
  departmentId: number,
  payload: DepartmentPayload
): Promise<DepartmentItem> => {
  return (await apiClient(`/api/departments/${departmentId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })) as DepartmentItem;
};

export const deleteDepartment = async (departmentId: number): Promise<void> => {
  await apiClient(`/api/departments/${departmentId}`, {
    method: 'DELETE',
  });
};

export const launchDepartmentPasswordPage = async (
  departmentId: number
): Promise<string> => {
  const res = (await apiClient(`/api/departments/${departmentId}/password-launch`, {
    method: 'POST',
  })) as { launchUrl?: string };

  if (!res?.launchUrl) {
    throw new Error('Backend did not return a hosted password launch URL.');
  }
  return res.launchUrl;
};
