import { apiClient } from '../../services/apiClient';
import type { TerritoryOption } from '../../types/complaints';
import type {
  DepartmentCredentialsPayload,
  DepartmentItem,
  DepartmentPayload,
} from '../../types/departments';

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

export const updateDepartmentCredentials = async (
  departmentId: number,
  payload: DepartmentCredentialsPayload
): Promise<DepartmentItem> => {
  return (await apiClient(`/api/departments/${departmentId}/credentials`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })) as DepartmentItem;
};
