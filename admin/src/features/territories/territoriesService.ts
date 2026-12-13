import { apiClient } from '../../services/apiClient';
import type { TerritoryItem, TerritoryPayload } from '../../types/territories';

export const fetchTerritories = async (): Promise<TerritoryItem[]> => {
  return (await apiClient('/api/territories/admin')) as TerritoryItem[];
};

export const createTerritory = async (payload: TerritoryPayload): Promise<TerritoryItem> => {
  return (await apiClient('/api/territories', {
    method: 'POST',
    body: JSON.stringify(payload),
  })) as TerritoryItem;
};

export const updateTerritory = async (
  territoryId: number,
  payload: TerritoryPayload
): Promise<TerritoryItem> => {
  return (await apiClient(`/api/territories/${territoryId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })) as TerritoryItem;
};

export const deleteTerritory = async (territoryId: number): Promise<void> => {
  await apiClient(`/api/territories/${territoryId}`, {
    method: 'DELETE',
  });
};
