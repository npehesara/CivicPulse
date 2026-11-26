export interface DepartmentItem {
  departmentId: number;
  departmentName: string;
  description: string | null;
  contactNumber: string | null;
  email: string | null;
  territoryId: number | null;
  territoryName: string | null;
}

export interface DepartmentPayload {
  departmentName: string;
  description: string | null;
  contactNumber: string | null;
  email: string | null;
  territoryId: number | null;
}
