export type TerritoryType = 'PROVINCE' | 'DISTRICT' | string;

export interface TerritoryItem {
  territoryId: number;
  territoryName: string;
  territoryType: TerritoryType | null;
  parentTerritoryId: number | null;
  parentTerritoryName: string | null;
  boundaryGeometry: string | null;
  createdAt: string | null;
}

export interface TerritoryPayload {
  territoryName: string;
  territoryType: TerritoryType;
  parentTerritoryId: number | null;
  boundaryGeometry: string | null;
}
