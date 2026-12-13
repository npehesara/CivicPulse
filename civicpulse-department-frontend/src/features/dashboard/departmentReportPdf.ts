import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { mapBackendStatusToStage, getWorkflowStageMeta } from './statusWorkflow';
import type { IssueResponse, ModerationStatus } from './types';
import { formatDateTime } from './utils';

export interface DepartmentReportInput {
  departmentName: string;
  territoryName?: string | null;
  issues: IssueResponse[];
  moderationMap: Record<number, ModerationStatus>;
  generatedAt?: Date;
}

export interface DepartmentReportStats {
  total: number;
  pending: number;
  inProgress: number;
  resolved: number;
  rejected: number;
}

export function computeDepartmentReportStats(
  issues: IssueResponse[],
  moderationMap: Record<number, ModerationStatus>
): DepartmentReportStats {
  let pending = 0;
  let inProgress = 0;
  let resolved = 0;
  let rejected = 0;

  for (const issue of issues) {
    const stage = mapBackendStatusToStage(issue.statusName);
    if (stage === 'PENDING') pending += 1;
    else if (stage === 'IDENTIFYING' || stage === 'SOLVING') inProgress += 1;
    else if (stage === 'DONE') resolved += 1;

    if (moderationMap[issue.issueId] === 'REJECTED') {
      rejected += 1;
    }
  }

  return {
    total: issues.length,
    pending,
    inProgress,
    resolved,
    rejected,
  };
}

function toSafeFilenameSlug(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'department';
}

export function generateDepartmentReportPdf(input: DepartmentReportInput): void {
  const generatedAt = input.generatedAt ?? new Date();
  const stats = computeDepartmentReportStats(input.issues, input.moderationMap);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 40;

  // Header band
  doc.setFillColor(15, 118, 110);
  doc.rect(0, 0, pageWidth, 84, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('CivicPulse Department Issue Report', marginX, 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  const subtitleParts = [`Department: ${input.departmentName}`];
  if (input.territoryName) {
    subtitleParts.push(`Territory: ${input.territoryName}`);
  }
  doc.text(subtitleParts.join('   |   '), marginX, 56);
  doc.text(`Generated: ${generatedAt.toLocaleString()}`, marginX, 72);

  // Summary Statistics Section
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('Issue Summary & Statistics', marginX, 114);

  autoTable(doc, {
    startY: 124,
    margin: { left: marginX, right: marginX },
    head: [['Metric', 'Count', 'Share of Assigned']],
    body: [
      ['Total Assigned Issues', String(stats.total), stats.total > 0 ? '100%' : '0%'],
      [
        'Pending Issues',
        String(stats.pending),
        stats.total > 0 ? `${Math.round((stats.pending / stats.total) * 100)}%` : '0%',
      ],
      [
        'In-Progress Issues (Identifying / Solving)',
        String(stats.inProgress),
        stats.total > 0 ? `${Math.round((stats.inProgress / stats.total) * 100)}%` : '0%',
      ],
      [
        'Resolved Issues',
        String(stats.resolved),
        stats.total > 0 ? `${Math.round((stats.resolved / stats.total) * 100)}%` : '0%',
      ],
      [
        'Rejected Issues',
        String(stats.rejected),
        stats.total > 0 ? `${Math.round((stats.rejected / stats.total) * 100)}%` : '0%',
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [15, 118, 110], textColor: 255, fontStyle: 'bold' },
    styles: { fontSize: 10, cellPadding: 7 },
    columnStyles: {
      1: { halign: 'right', cellWidth: 70 },
      2: { halign: 'right', cellWidth: 110 },
    },
  });

  const afterSummaryY =
    (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 280;

  // Assigned Issues Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('Assigned Issues Breakdown', marginX, afterSummaryY + 26);

  if (input.issues.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No issues are currently assigned to this department.', marginX, afterSummaryY + 46);
  } else {
    autoTable(doc, {
      startY: afterSummaryY + 36,
      margin: { left: marginX, right: marginX },
      head: [['ID', 'Title', 'Stage', 'Decision', 'Severity', 'Reported']],
      body: input.issues.map((issue) => {
        const stageLabel = getWorkflowStageMeta(mapBackendStatusToStage(issue.statusName)).label;
        const modDecision = input.moderationMap[issue.issueId] || 'PENDING';
        return [
          `#${issue.issueId}`,
          issue.title,
          stageLabel,
          modDecision,
          issue.severity || '—',
          formatDateTime(issue.createdAt),
        ];
      }),
      theme: 'striped',
      headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
      styles: { fontSize: 8.5, cellPadding: 5, overflow: 'linebreak' },
      columnStyles: {
        0: { cellWidth: 42 },
        1: { cellWidth: 175 },
        2: { cellWidth: 72 },
        3: { cellWidth: 66 },
        4: { cellWidth: 55 },
        5: { cellWidth: 105 },
      },
    });
  }

  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `CivicPulse Department Report • ${input.departmentName} • Page ${p} of ${pageCount}`,
      marginX,
      doc.internal.pageSize.getHeight() - 22
    );
  }

  const datePart = generatedAt.toISOString().slice(0, 10);
  doc.save(`civicpulse-${toSafeFilenameSlug(input.departmentName)}-report-${datePart}.pdf`);
}
