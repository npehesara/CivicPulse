import React, { useMemo, useState } from 'react';
import { CheckCircle2, Eye, History, MapPin, XCircle } from 'lucide-react';
import type { IssueResponse, ModerationStatus } from '../types';
import { getWorkflowStageMeta, mapBackendStatusToStage } from '../statusWorkflow';
import { formatDateTime } from '../utils';

interface ProblemHistoryViewProps {
  issues: IssueResponse[];
  moderationMap: Record<number, ModerationStatus>;
  onSelectIssue: (issue: IssueResponse) => void;
}

type HistoryFilter = 'ALL' | 'DONE' | 'REJECTED';

export const ProblemHistoryView: React.FC<ProblemHistoryViewProps> = ({
  issues,
  moderationMap,
  onSelectIssue,
}) => {
  const [filter, setFilter] = useState<HistoryFilter>('ALL');

  const historicalIssues = useMemo(() => {
    return issues
      .filter((issue) => {
        const stage = mapBackendStatusToStage(issue.statusName);
        const mod = moderationMap[issue.issueId];
        const isDone = stage === 'DONE';
        const isRejected = mod === 'REJECTED';

        if (filter === 'DONE') return isDone;
        if (filter === 'REJECTED') return isRejected;
        return isDone || isRejected;
      })
      .sort((a, b) => {
        const tA = new Date(a.updatedAt || a.createdAt).getTime();
        const tB = new Date(b.updatedAt || b.createdAt).getTime();
        return tB - tA;
      });
  }, [issues, moderationMap, filter]);

  const doneCount = useMemo(
    () => issues.filter((i) => mapBackendStatusToStage(i.statusName) === 'DONE').length,
    [issues]
  );

  const rejectedCount = useMemo(
    () => issues.filter((i) => moderationMap[i.issueId] === 'REJECTED').length,
    [issues, moderationMap]
  );

  return (
    <section className="history-section">
      <div className="history-header">
        <div>
          <h2 className="section-title">
            <History size={20} /> Problem History
          </h2>
          <p className="section-subtitle">
            Archive of completed (Done) and rejected reports handled by your department.
          </p>
        </div>

        <div className="history-filter-pills">
          <button
            type="button"
            className={`pill-btn ${filter === 'ALL' ? 'active' : ''}`}
            onClick={() => setFilter('ALL')}
          >
            All History ({doneCount + rejectedCount})
          </button>
          <button
            type="button"
            className={`pill-btn ${filter === 'DONE' ? 'active' : ''}`}
            onClick={() => setFilter('DONE')}
          >
            <CheckCircle2 size={14} /> Done ({doneCount})
          </button>
          <button
            type="button"
            className={`pill-btn ${filter === 'REJECTED' ? 'active' : ''}`}
            onClick={() => setFilter('REJECTED')}
          >
            <XCircle size={14} /> Rejected ({rejectedCount})
          </button>
        </div>
      </div>

      {historicalIssues.length === 0 ? (
        <div className="empty-state-card">
          <History size={32} />
          <h3>No historical problems match your filters</h3>
          <p>
            Completed (Done) and Rejected problems matching your current search and date filters will
            appear here.
          </p>
        </div>
      ) : (
        <div className="history-table-wrap">
          <table className="history-table">
            <thead>
              <tr>
                <th>Problem</th>
                <th>Category &amp; Location</th>
                <th>Reported</th>
                <th>Last Updated</th>
                <th>Outcome</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {historicalIssues.map((issue) => {
                const stageMeta = getWorkflowStageMeta(mapBackendStatusToStage(issue.statusName));
                const mod = moderationMap[issue.issueId];
                const isRejected = mod === 'REJECTED';

                return (
                  <tr key={issue.issueId}>
                    <td>
                      <div className="table-problem-title">
                        <span className="id-chip">#{issue.issueId}</span>
                        <strong>{issue.title}</strong>
                      </div>
                      <span className="table-sub">
                        By {issue.userFullName || 'Citizen'} &middot; {issue.severity}
                      </span>
                    </td>
                    <td>
                      <div>{issue.categoryName || 'General'}</div>
                      <div className="table-sub">
                        <MapPin size={12} />{' '}
                        {issue.locationPoint || issue.territoryName || 'No location label'}
                      </div>
                    </td>
                    <td>{formatDateTime(issue.createdAt)}</td>
                    <td>{formatDateTime(issue.updatedAt || issue.createdAt)}</td>
                    <td>
                      <div className="outcome-stack">
                        <span className={`stage-pill stage-${stageMeta.key.toLowerCase()}`}>
                          {stageMeta.label}
                        </span>
                        {isRejected && <span className="mod-pill mod-rejected">Rejected</span>}
                      </div>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn-secondary-sm"
                        onClick={() => onSelectIssue(issue)}
                      >
                        <Eye size={14} />
                        <span>View History</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
