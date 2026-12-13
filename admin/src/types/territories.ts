export interface TerritoryItem {
  territoryId: number;
  territoryName: string;
  territoryType: string | null;
  parentTerritoryId: number | null;
  parentTerritoryName: string | null;
  boundaryGeometry: string | null;
  isActive: boolean;
  createdAt: string | null;
}

export interface TerritoryPayload {
  territoryName: string;
  territoryType: string;
  boundaryGeometry: string | null;
  clearBoundary?: boolean;
  isActive: boolean;
}
