import type { StatusResponse } from './types';

export type WorkflowStageKey = 'PENDING' | 'IDENTIFYING' | 'SOLVING' | 'DONE';

export interface WorkflowStage {
  key: WorkflowStageKey;
  stepNumber: number;
  label: string;
  shortLabel: string;
  description: string;
  backendAliases: string[];
}

export const WORKFLOW_STAGES: WorkflowStage[] = [
  {
    key: 'PENDING',
    stepNumber: 1,
    label: 'Pending',
    shortLabel: 'Pending',
    description: 'Newly reported problem awaiting initial triage',
    backendAliases: ['PENDING', 'REPORTED', 'OPEN', 'NEW'],
  },
  {
    key: 'IDENTIFYING',
    stepNumber: 2,
    label: 'Identifying the Problem',
    shortLabel: 'Identifying',
    description: 'Department is reviewing, inspecting, and verifying the issue',
    backendAliases: [
      'IDENTIFYING',
      'IDENTIFYING_THE_PROBLEM',
      'IDENTIFYING PROBLEM',
      'UNDER_REVIEW',
      'ASSIGNED',
      'INVESTIGATING',
      'IN_REVIEW',
    ],
  },
  {
    key: 'SOLVING',
    stepNumber: 3,
    label: 'Solving',
    shortLabel: 'Solving',
    description: 'Field team or department is actively resolving the problem',
    backendAliases: ['SOLVING', 'IN_PROGRESS', 'WORKING', 'PROCESSING', 'ONGOING'],
  },
  {
    key: 'DONE',
    stepNumber: 4,
    label: 'Done',
    shortLabel: 'Done',
    description: 'Problem resolved and completed',
    backendAliases: ['DONE', 'RESOLVED', 'COMPLETED', 'CLOSED'],
  },
];

const normalizeStatusName = (name?: string | null): string =>
  (name || '').trim().toUpperCase().replace(/[\s-]+/g, '_');

export const mapBackendStatusToStage = (statusName?: string | null): WorkflowStageKey => {
  const normalized = normalizeStatusName(statusName);
  for (const stage of WORKFLOW_STAGES) {
    if (stage.backendAliases.some((alias) => normalizeStatusName(alias) === normalized)) {
      return stage.key;
    }
  }
  return 'PENDING';
};

export const getWorkflowStageMeta = (key: WorkflowStageKey): WorkflowStage => {
  return WORKFLOW_STAGES.find((s) => s.key === key) || WORKFLOW_STAGES[0];
};

export const resolveBackendStatusForStage = (
  stageKey: WorkflowStageKey,
  availableStatuses: StatusResponse[]
): StatusResponse | null => {
  const stage = getWorkflowStageMeta(stageKey);
  for (const alias of stage.backendAliases) {
    const normalizedAlias = normalizeStatusName(alias);
    const match = availableStatuses.find(
      (st) => normalizeStatusName(st.statusName) === normalizedAlias
    );
    if (match) {
      return match;
    }
  }
  return null;
};

export const isHistoricalStage = (statusName?: string | null): boolean => {
  return mapBackendStatusToStage(statusName) === 'DONE';
};
