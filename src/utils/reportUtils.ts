import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import { Document, Packer, Paragraph, TextRun, Table as DocxTable, TableRow, TableCell, WidthType, HeadingLevel, AlignmentType } from 'docx';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import { stripHtmlToText } from './evidenceRichText';
import { normalizePdfEvidenceBody } from './pdfEvidenceText';
import { pdfReportBlocks, pdfReportParagraphs, TestRunPdfLayout } from './testRunPdfLayout';
import {
  PublicUatSessionSummary,
  RegressionCycle,
  TestCase,
  TestResult,
  TestRun,
  TestRunResult,
  Functionality,
} from '../types';
import dayjs from 'dayjs';
import { formatDate, tr } from '../i18n/format';
import {
  labelAutomationStatus,
  labelEnvironment,
  labelExecutionStatus,
  labelPriority,
  labelSeverity,
  labelTestResult,
  labelTestType,
} from '../i18n/labels';

export interface TestRunPdfExportData {
  testRun: TestRun;
  results: TestRunResult[];
  functionalities: Functionality[];
  testCases: TestCase[];
  publicUatSession?: PublicUatSessionSummary | null;
}

export interface DeliveryUnitProgressDocxData {
  projectName: string;
  deliveryUnitName: string;
  typeLabel: string;
  statusLabel: string;
  generatedAtLabel: string;
  periodLabel: string;
  proposalName?: string;
  proposalOwner: string;
  scopeDescription: string;
  executiveSummary: string;
  aiIntroduction?: string;
  aiObjectives?: string;
  aiConclusion?: string;
  metrics: {
    totalFunctionalities: number;
    completedCount: number;
    inProgressCount: number;
    pendingCount: number;
    failedCount: number;
    activeBugsCount: number;
    testCasesCount: number;
    progressPercent: number;
  };
  activities: Array<{
    name: string;
    category?: string;
  }>;
  functionalities: Array<{
    functionality: string;
    module: string;
    status: string;
    priority: string;
    qaStatus: string;
    bugs: number;
    observations: string;
  }>;
}

export interface QaStrategyCandidatesPdfData {
  projectName?: string;
  generatedAt?: string;
  summary: {
    actionableCount: number;
    highPriorityCount: number;
    coveredCount: number;
    suggestedCoveragePercent: number;
    uiCount: number;
    postmanCount: number;
    k6Count: number;
    total: number;
  };
  recommendations: Array<{
    functionalityName: string;
    module: string;
    currentCoverage: {
      totalCases: number;
      automatedCases: number;
      candidateCases: number;
      manualCases: number;
    };
    recommendedCategory: string;
    recommendedTool: string;
    priority: string;
    score: number;
    reasons: string[];
    relatedTestCases: Array<{
      id: string;
      title: string;
      automationStatus?: string | null;
    }>;
  }>;
}

/**
 * Generates an Excel report for a specific cycle
 */
export const exportCycleToExcel = (cycle: RegressionCycle) => {
  const data = cycle.executions.map(ex => ({
    [tr('reports.utils.colId')]: ex.functionalityId,
    [tr('reports.utils.colModule')]: ex.module,
    [tr('reports.utils.colFunctionality')]: ex.functionalityName,
    [tr('reports.utils.colTestCase')]: ex.testCaseTitle || 'N/A',
    [tr('reports.utils.colResult')]: labelTestResult(ex.result, tr),
    [tr('reports.utils.colExecuted')]: ex.executed ? tr('reports.utils.yes') : tr('reports.utils.no'),
    [tr('reports.utils.colDate')]: ex.date || 'N/A',
    [tr('reports.utils.colBugId')]: ex.bugId || '',
    [tr('reports.utils.colSeverity')]: labelSeverity(ex.severity || '', tr),
    [tr('reports.utils.colEvidence')]: ex.evidence || ''
  }));

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, tr('reports.utils.sheetResults'));
  
  const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([excelBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  saveAs(blob, `${tr('reports.utils.fileReport')}_${cycle.cycleId}_${dayjs().format('YYYYMMDD')}.xlsx`);
};

/**
 * Generates a DOCX report for a specific cycle
 */
export const exportCycleToDocx = async (cycle: RegressionCycle) => {
  const tableRows = [
    new TableRow({
      children: [
        new TableCell({ children: [new Paragraph({ text: tr('reports.utils.colId'), style: 'Strong' })] }),
        new TableCell({ children: [new Paragraph({ text: tr('reports.utils.colFunctionalityCase'), style: 'Strong' })] }),
        new TableCell({ children: [new Paragraph({ text: tr('reports.utils.colResult'), style: 'Strong' })] }),
        new TableCell({ children: [new Paragraph({ text: tr('reports.utils.colBug'), style: 'Strong' })] }),
      ],
    }),
    ...cycle.executions.map(ex => new TableRow({
      children: [
        new TableCell({ children: [new Paragraph(ex.functionalityId)] }),
        new TableCell({ children: [new Paragraph(`${ex.functionalityName}${ex.testCaseTitle ? ` - ${ex.testCaseTitle}` : ''}`)] }),
        new TableCell({ children: [new Paragraph(labelTestResult(ex.result, tr))] }),
        new TableCell({ children: [new Paragraph(ex.bugId || '-')] }),
      ],
    })),
  ];

  const doc = new Document({
    sections: [{
      properties: {},
      children: [
        new Paragraph({
          text: tr('reports.utils.testReportTitle', { id: cycle.cycleId }),
          heading: HeadingLevel.HEADING_1,
          alignment: AlignmentType.CENTER,
        }),
        new Paragraph({
          children: [
            new TextRun({ text: tr('reports.utils.dateLine', { date: formatDate(cycle.date, 'short') }), bold: true }),
            new TextRun({ text: ` | Sprint: ${cycle.sprint || 'N/A'}`, bold: true }),
          ],
          spacing: { before: 200, after: 400 },
        }),
        new Paragraph({
          text: tr('reports.utils.cycleSummary', { passed: cycle.passed, failed: cycle.failed, pending: cycle.pending }),
          spacing: { after: 400 },
        }),
        new DocxTable({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: tableRows,
        }),
      ],
    }],
  });

  const blob = await Packer.toBlob(doc);
  saveAs(blob, `${tr('reports.utils.fileReport')}_${cycle.cycleId}_${dayjs().format('YYYYMMDD')}.docx`);
};

export const exportDeliveryUnitProgressToDocx = async (
  report: DeliveryUnitProgressDocxData,
) => {
  const metricRows = [
    [tr('reports.utils.metricFunctionalities'), String(report.metrics.totalFunctionalities)],
    [tr('reports.utils.metricCompleted'), String(report.metrics.completedCount)],
    [tr('reports.common.inProgress'), String(report.metrics.inProgressCount)],
    [tr('reports.utils.metricPending'), String(report.metrics.pendingCount)],
    [tr('reports.utils.metricFailedBlocked'), String(report.metrics.failedCount)],
    [tr('reports.utils.metricActiveBugs'), String(report.metrics.activeBugsCount)],
    [tr('reports.utils.metricAssociatedCases'), String(report.metrics.testCasesCount)],
    [tr('reports.utils.metricOverallProgress'), `${report.metrics.progressPercent}%`],
  ];

  const metricsTable = new DocxTable({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: metricRows.map(([label, value], index) =>
      new TableRow({
        children: [
          new TableCell({
            width: { size: 45, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                children: [
                  new TextRun({
                    text: label,
                    bold: index === 0,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 55, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                children: [
                  new TextRun({
                    text: value,
                    bold: true,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ),
  });

  const activityParagraphs =
    report.activities.length > 0
      ? report.activities.flatMap(activity => [
          new Paragraph({
            children: [new TextRun({ text: activity.name, bold: true })],
            spacing: { before: 140 },
          }),
          new Paragraph(activity.category || tr('reports.utils.noCategory')),
        ])
      : [new Paragraph(tr('reports.utils.noActivities'))];

  const functionalityRows = [
    new TableRow({
      children: [
        new TableCell({ children: [new Paragraph({ text: tr('reports.utils.colFunctionality'), style: 'Strong' })] }),
        new TableCell({ children: [new Paragraph({ text: tr('reports.utils.colModule'), style: 'Strong' })] }),
        new TableCell({ children: [new Paragraph({ text: tr('reports.utils.colStatus'), style: 'Strong' })] }),
        new TableCell({ children: [new Paragraph({ text: tr('reports.utils.colPriority'), style: 'Strong' })] }),
        new TableCell({ children: [new Paragraph({ text: tr('reports.utils.colQaStatus'), style: 'Strong' })] }),
        new TableCell({ children: [new Paragraph({ text: tr('reports.utils.colBugs'), style: 'Strong' })] }),
        new TableCell({ children: [new Paragraph({ text: tr('reports.utils.colObservations'), style: 'Strong' })] }),
      ],
    }),
    ...(report.functionalities.length > 0
      ? report.functionalities.map(item =>
          new TableRow({
            children: [
              new TableCell({ children: [new Paragraph(item.functionality || '-')] }),
              new TableCell({ children: [new Paragraph(item.module || '-')] }),
              new TableCell({ children: [new Paragraph(item.status || '-')] }),
              new TableCell({ children: [new Paragraph(item.priority || '-')] }),
              new TableCell({ children: [new Paragraph(item.qaStatus || '-')] }),
              new TableCell({ children: [new Paragraph(String(item.bugs ?? 0))] }),
              new TableCell({ children: [new Paragraph(item.observations || '-')] }),
            ],
          }),
        )
      : [
          new TableRow({
            children: [
              new TableCell({
                columnSpan: 7,
                children: [
                  new Paragraph(tr('reports.utils.noFunctionalities')),
                ],
              }),
            ],
          }),
        ]),
  ];

  const objectiveLines = (report.aiObjectives || '')
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => line.replace(/^[-*]\s*/, ''));

  const objectivesParagraphs =
    objectiveLines.length > 0
      ? objectiveLines.map(
          line =>
            new Paragraph({
              text: line,
              bullet: { level: 0 },
            }),
        )
      : [new Paragraph(tr('reports.utils.noAiObjectives'))];

  const doc = new Document({
    sections: [
      {
        properties: {},
        children: [
          new Paragraph({
            text: tr('reports.utils.progressReportTitle'),
            heading: HeadingLevel.HEADING_1,
            alignment: AlignmentType.CENTER,
          }),
          new Paragraph({
            text: report.deliveryUnitName,
            heading: HeadingLevel.HEADING_2,
            alignment: AlignmentType.CENTER,
          }),
          new Paragraph({
            children: [
              new TextRun({ text: tr('reports.utils.labelProject') + ' ', bold: true }),
              new TextRun(report.projectName),
            ],
            spacing: { before: 240 },
          }),
          new Paragraph({
            children: [
              new TextRun({ text: tr('reports.utils.labelUnit') + ' ', bold: true }),
              new TextRun(`${report.typeLabel} | ${report.statusLabel}`),
            ],
          }),
          new Paragraph({
            children: [
              new TextRun({ text: tr('reports.utils.labelPeriod') + ' ', bold: true }),
              new TextRun(report.periodLabel),
            ],
          }),
          new Paragraph({
            children: [
              new TextRun({ text: tr('reports.utils.labelProposal') + ' ', bold: true }),
              new TextRun(report.proposalName || tr('reports.utils.notDefinedF')),
            ],
          }),
          new Paragraph({
            children: [
              new TextRun({ text: tr('reports.utils.labelOwner') + ' ', bold: true }),
              new TextRun(report.proposalOwner),
            ],
          }),
          new Paragraph({
            children: [
              new TextRun({ text: tr('reports.utils.labelGeneratedAt') + ' ', bold: true }),
              new TextRun(report.generatedAtLabel),
            ],
            spacing: { after: 320 },
          }),
          new Paragraph({
            text: tr('reports.utils.unitScope'),
            heading: HeadingLevel.HEADING_3,
          }),
          new Paragraph(report.scopeDescription),
          new Paragraph({
            text: tr('reports.utils.executiveSummary'),
            heading: HeadingLevel.HEADING_3,
            spacing: { before: 280 },
          }),
          new Paragraph(report.executiveSummary),
          new Paragraph({
            text: tr('reports.utils.mainMetrics'),
            heading: HeadingLevel.HEADING_3,
            spacing: { before: 280 },
          }),
          metricsTable,
          new Paragraph({
            text: tr('reports.utils.aiSummary'),
            heading: HeadingLevel.HEADING_3,
            spacing: { before: 280 },
          }),
          new Paragraph({
            children: [new TextRun({ text: tr('reports.utils.introduction'), bold: true })],
          }),
          new Paragraph(report.aiIntroduction || tr('reports.utils.noIntroduction')),
          new Paragraph({
            children: [new TextRun({ text: tr('reports.utils.objectives'), bold: true })],
            spacing: { before: 180 },
          }),
          ...objectivesParagraphs,
          new Paragraph({
            children: [new TextRun({ text: tr('reports.utils.conclusion'), bold: true })],
            spacing: { before: 180 },
          }),
          new Paragraph(report.aiConclusion || tr('reports.utils.noConclusion')),
          new Paragraph({
            text: tr('reports.utils.activitiesDone'),
            heading: HeadingLevel.HEADING_3,
            spacing: { before: 280 },
          }),
          ...activityParagraphs,
          new Paragraph({
            text: tr('reports.utils.includedFunctionalities'),
            heading: HeadingLevel.HEADING_3,
            spacing: { before: 280 },
          }),
          new DocxTable({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: functionalityRows,
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const safeName = report.deliveryUnitName.replace(/[\\/:*?"<>|]+/g, '_').trim() || tr('reports.utils.fileUnitFallback');
  saveAs(blob, `${tr('reports.utils.fileProgressReport')}_${safeName}_${dayjs().format('YYYYMMDD')}.docx`);
};

/**
 * Generates a PDF report from an HTML element
 */
export const exportToPdf = async (elementId: string, filename: string) => {
  const element = document.getElementById(elementId);
  if (!element) return;

  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    logging: false,
    backgroundColor: '#ffffff'
  });

  const imgData = canvas.toDataURL('image/png');
  const pdf = new jsPDF('p', 'mm', 'a4');
  const imgProps = pdf.getImageProperties(imgData);
  const pdfWidth = pdf.internal.pageSize.getWidth();
  const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;

  pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
  pdf.save(`${filename}.pdf`);
};

async function captureElementAsCanvas(elementId: string) {
  const element = document.getElementById(elementId);
  if (!element) {
    throw new Error(`Element ${elementId} not found`);
  }

  return html2canvas(element, {
    scale: 2,
    useCORS: true,
    logging: false,
    backgroundColor: '#ffffff',
  });
}

export const exportReportAsImage = async (elementId: string, filename: string) => {
  const canvas = await captureElementAsCanvas(elementId);
  const imageUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = imageUrl;
  link.download = `${filename}.png`;
  link.click();
};

export const printReportCapture = async (elementId: string, title: string) => {
  const canvas = await captureElementAsCanvas(elementId);
  const imageUrl = canvas.toDataURL('image/png');
  const printWindow = window.open('', '_blank', 'noopener,noreferrer,width=1200,height=900');

  if (!printWindow) {
    throw new Error('PRINT_WINDOW_BLOCKED');
  }

  printWindow.document.write(`
    <html>
      <head>
        <title>${title}</title>
        <style>
          body {
            margin: 0;
            padding: 24px;
            background: #ffffff;
            font-family: Arial, sans-serif;
            text-align: center;
          }
          img {
            width: 100%;
            max-width: 1100px;
            height: auto;
            display: block;
            margin: 0 auto;
          }
          @media print {
            body {
              padding: 0;
            }
            img {
              max-width: 100%;
            }
          }
        </style>
      </head>
      <body>
        <img src="${imageUrl}" alt="${title}" />
      </body>
    </html>
  `);
  printWindow.document.close();
  printWindow.focus();

  setTimeout(() => {
    printWindow.print();
  }, 250);
};

async function convertImageUrlToDataUrl(imageUrl: string) {
  return new Promise<string>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d');

      if (!context) {
        reject(new Error('IMAGE_CONTEXT_MISSING'));
        return;
      }

      context.drawImage(image, 0, 0);
      resolve(canvas.toDataURL('image/jpeg', 0.92));
    };
    image.onerror = () => reject(new Error('IMAGE_LOAD_FAILED'));
    image.src = imageUrl;
  });
}

async function normalizeImageSourceForPdf(imageSource: string) {
  const source = String(imageSource || '').trim();
  if (!source) {
    throw new Error('IMAGE_SOURCE_MISSING');
  }

  if (!source.startsWith('data:')) {
    return convertImageUrlToDataUrl(source);
  }

  return new Promise<string>((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d');

      if (!context) {
        reject(new Error('IMAGE_CONTEXT_MISSING'));
        return;
      }

      context.drawImage(image, 0, 0);
      resolve(canvas.toDataURL('image/jpeg', 0.92));
    };
    image.onerror = () => reject(new Error('IMAGE_LOAD_FAILED'));
    image.src = source;
  });
}

function pdfText(pdf: jsPDF, text: string, x: number, y: number, maxWidth: number) {
  const normalizedText = String(text || '').replace(/\s+/g, ' ').trim() || 'N/A';
  const lines = pdf.splitTextToSize(normalizedText, maxWidth);
  pdf.text(lines, x, y);
  return y + lines.length * 6;
}

function stripLeadingEvidenceEmoji(value: string) {
  return value
    .replace(/^(?:\u2705|âœ…|Ã¢Å“â€¦)\s*/u, '')
    .replace(/^(?:\u26A0\uFE0F|\u26A0|âš ï¸|âš |Ã¢Å¡Â Ã¯Â¸Â|Ã¢Å¡Â )\s*/u, '')
    .replace(/^(?:\u274C|âŒ|Ã¢ÂÅ’)\s*/u, '')
    .trim();
}

function normalizePdfEvidenceText(notes?: string | null) {
  return stripHtmlToText(notes || '')
    .replace(/âœ…|✅/g, `[${tr('reports.utils.pdfVerified')}]`)
    .replace(/âš ï¸|⚠️|⚠/g, `[${tr('reports.utils.pdfWarning')}]`)
    .replace(/âŒ|❌/g, `[${tr('reports.utils.pdfError')}]`)
    .replace(/\s+/g, ' ')
    .trim();
}

type PdfEvidenceIconKind = 'verified' | 'warning' | 'error';

function parsePdfEvidenceNotesWithIcon(notes?: string | null) {
  const normalized = stripHtmlToText(notes || '').replace(/\s+/g, ' ').trim();

  const iconMatchers: Array<{ icon: PdfEvidenceIconKind; pattern: RegExp }> = [
    { icon: 'verified', pattern: /^(?:Ã¢Å“â€¦|âœ…|✅)\s*/ },
    { icon: 'warning', pattern: /^(?:Ã¢Å¡Â Ã¯Â¸Â|âš ï¸|âš |⚠️|⚠)\s*/ },
    { icon: 'error', pattern: /^(?:Ã¢ÂÅ’|âŒ|❌)\s*/ },
  ];

  for (const matcher of iconMatchers) {
    if (matcher.pattern.test(normalized)) {
      return {
        icon: matcher.icon,
        text: normalized.replace(matcher.pattern, '').trim(),
      };
    }
  }

  return {
    icon: null as PdfEvidenceIconKind | null,
    text: normalized,
  };
}

function buildPdfEvidenceIconDataUrl(icon: PdfEvidenceIconKind) {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const context = canvas.getContext('2d');

  if (!context) {
    throw new Error('PDF_ICON_CONTEXT_MISSING');
  }

  if (icon === 'verified') {
    context.fillStyle = '#dcfce7';
    context.strokeStyle = '#86efac';
    context.lineWidth = 2;
    context.beginPath();
    context.roundRect(3, 3, 26, 26, 6);
    context.fill();
    context.stroke();

    context.strokeStyle = '#16a34a';
    context.lineWidth = 3;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.beginPath();
    context.moveTo(9, 16);
    context.lineTo(14, 21);
    context.lineTo(23, 10);
    context.stroke();
  }

  if (icon === 'warning') {
    context.fillStyle = '#fef3c7';
    context.strokeStyle = '#f59e0b';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(16, 4);
    context.lineTo(28, 27);
    context.lineTo(4, 27);
    context.closePath();
    context.fill();
    context.stroke();

    context.fillStyle = '#92400e';
    context.fillRect(14.5, 11, 3, 8);
    context.beginPath();
    context.arc(16, 23, 1.8, 0, Math.PI * 2);
    context.fill();
  }

  if (icon === 'error') {
    context.fillStyle = '#fee2e2';
    context.strokeStyle = '#fca5a5';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(16, 16, 12, 0, Math.PI * 2);
    context.fill();
    context.stroke();

    context.strokeStyle = '#dc2626';
    context.lineWidth = 3;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(11, 11);
    context.lineTo(21, 21);
    context.moveTo(21, 11);
    context.lineTo(11, 21);
    context.stroke();
  }

  return canvas.toDataURL('image/png');
}

function parsePdfEvidenceNotesForExport(notes?: string | null) {
  const container = document.createElement('textarea');
  container.innerHTML = stripHtmlToText(notes || '');
  const normalized = container.value.trim();

  const iconMatchers: Array<{ icon: PdfEvidenceIconKind; pattern: RegExp }> = [
    { icon: 'verified', pattern: /^(?:\u2705|✅|âœ…)\s*/u },
    { icon: 'warning', pattern: /^(?:\u26A0\uFE0F|\u26A0|⚠️|⚠|âš ï¸|âš )\s*/u },
    { icon: 'error', pattern: /^(?:\u274C|❌|âŒ)\s*/u },
  ];

  for (const matcher of iconMatchers) {
    if (matcher.pattern.test(normalized)) {
      return {
        icon: matcher.icon,
        text: normalizePdfEvidenceBody(normalized.replace(matcher.pattern, '')),
      };
    }
  }

  return {
    icon: null as PdfEvidenceIconKind | null,
    text: normalizePdfEvidenceBody(normalized),
  };
}

export const buildTestRunPdf = async ({
  testRun,
  results,
  functionalities,
  testCases,
  publicUatSession,
}: TestRunPdfExportData) => {
  const pdf = new jsPDF('p', 'mm', 'a4');
  const safeResults = Array.isArray(results) ? results : [];
  const orderedResults = [...safeResults].sort((left, right) => {
    const leftOrder = typeof left.orderIndex === 'number' ? left.orderIndex : Number.MAX_SAFE_INTEGER;
    const rightOrder = typeof right.orderIndex === 'number' ? right.orderIndex : Number.MAX_SAFE_INTEGER;

    if (leftOrder !== rightOrder) {
      return leftOrder - rightOrder;
    }

    return left.testCaseId.localeCompare(right.testCaseId);
  });
  const safeFunctionalities = Array.isArray(functionalities) ? functionalities : [];
  const safeTestCases = Array.isArray(testCases) ? testCases : [];
  const functionalityById = new Map<string, (typeof safeFunctionalities)[number]>();
  const testCaseById = new Map<string, (typeof safeTestCases)[number]>();

  safeFunctionalities.forEach(item => {
    if (item.id) {
      functionalityById.set(item.id, item);
    }

    if (item.documentId) {
      functionalityById.set(item.documentId, item);
    }
  });

  safeTestCases.forEach(item => {
    if (item.id) {
      testCaseById.set(item.id, item);
    }

    if (item.documentId) {
      testCaseById.set(item.documentId, item);
    }
  });
  const layout = new TestRunPdfLayout(pdf, testRun.title || tr('reports.utils.pdfTestReport'));
  layout.text(tr('reports.utils.pdfRunReport', { type: (testRun.testType ? labelTestType(testRun.testType, tr) : '') || 'QA' }), 18, true);
  layout.y += 3;
  layout.text(testRun.title || tr('reports.utils.pdfTestRun'), 13, true);
  layout.y += 4;
  layout.text(tr('reports.utils.pdfMeta1', { date: testRun.executionDate || 'N/A', sprint: testRun.sprint || 'N/A', tester: testRun.tester || 'N/A' }), 10);
  layout.text(tr('reports.utils.pdfMeta2', { build: testRun.buildVersion || 'N/A', environment: labelEnvironment(testRun.environment, tr) || 'N/A', status: labelExecutionStatus(testRun.status, tr) }), 10);
  if (publicUatSession) {
    layout.text(tr('reports.utils.pdfPublicSession', { status: publicUatSession.status, name: publicUatSession.participant?.name || 'N/A', email: publicUatSession.participant?.email || 'N/A' }), 10);
  }
  const total = orderedResults.length;
  const passed = orderedResults.filter(result => result.result === TestResult.PASSED).length;
  const failed = orderedResults.filter(result => result.result === TestResult.FAILED).length;
  const blocked = orderedResults.filter(result => result.result === TestResult.BLOCKED).length;
  const pending = orderedResults.filter(result => result.result === TestResult.NOT_EXECUTED).length;
  layout.section(tr('reports.utils.pdfResultsSummary'), [
    tr('reports.utils.pdfResultsLine', { total, passed, failed, blocked, pending }),
  ]);

  for (const [index, result] of orderedResults.entries()) {
    const functionality = functionalityById.get(result.functionalityId);
    const testCase = testCaseById.get(result.testCaseId);
    layout.startCase(
      `${index + 1}. ${result.testCaseTitle || testCase?.title || tr('reports.utils.pdfTestCaseFallback')}`,
      tr('reports.utils.pdfCaseMeta', { module: result.moduleName || functionality?.module || 'N/A', functionality: result.functionalityName || functionality?.name || 'N/A' }),
      result.result,
    );
    await layout.richSection(tr('reports.utils.pdfPreconditions'), pdfReportBlocks(testCase?.preconditions, false, { keepIcons: true }));
    await layout.richSection(tr('reports.utils.pdfTestSteps'), pdfReportBlocks(testCase?.testSteps, true, { keepIcons: true }));
    await layout.richSection(tr('reports.utils.pdfExpectedResult'), pdfReportBlocks(result.expectedResult || testCase?.expectedResult, false, { keepIcons: true }));

    const parsedNotes = parsePdfEvidenceNotesForExport(result.notes || '');
    if (parsedNotes.icon || parsedNotes.text) {
      const iconLabel = parsedNotes.icon === 'verified' ? tr('reports.utils.pdfVerified') : parsedNotes.icon === 'warning' ? tr('reports.utils.pdfWarning') : tr('reports.utils.pdfError');
      layout.section(`${tr('reports.utils.pdfNotesEvidence')}${parsedNotes.icon ? ` · ${iconLabel}` : ''}`, pdfReportParagraphs(result.notes, false, { keepIcons: true }));
    }
    if (result.evidenceImage) {
      try {
        const imageData = await normalizeImageSourceForPdf(result.evidenceImage);
        const dimensions = pdf.getImageProperties(imageData);
        const scale = Math.min(layout.width / dimensions.width, (layout.bottom - 45) / dimensions.height);
        const imageHeight = dimensions.height * scale;
        layout.ensure(imageHeight + 16);
        layout.section(tr('reports.utils.pdfAttachedEvidence'), []);
        const fittedScale = Math.min(scale, (layout.bottom - layout.y) / dimensions.height);
        const fittedWidth = dimensions.width * fittedScale;
        const fittedHeight = dimensions.height * fittedScale;
        pdf.addImage(imageData, 'JPEG', layout.margin + (layout.width - fittedWidth) / 2, layout.y, fittedWidth, fittedHeight);
        layout.y += fittedHeight + 4;
      } catch (error) {
        console.warn('Skipping PDF evidence image because it could not be embedded.', error);
        layout.section(tr('reports.utils.pdfAttachedEvidenceRef'), pdfReportParagraphs(result.evidenceImage));
      }
    }
  }
  layout.finish();
  return pdf;
};

export const testRunPdfFileName = (testRun: Pick<TestRunPdfExportData['testRun'], 'title'>) => {
  const safeName = (testRun.title || 'Reporte_UAT').replace(/[\\/:*?"<>|]+/g, '_').trim();
  return `${safeName || 'Reporte_UAT'}_${dayjs().format('YYYYMMDD')}.pdf`;
};

export const exportTestRunToPdf = async (data: TestRunPdfExportData) => {
  const pdf = await buildTestRunPdf(data);
  pdf.save(testRunPdfFileName(data.testRun));
};

export const exportQaStrategyCandidatesToPdf = async ({
  projectName,
  generatedAt,
  summary,
  recommendations,
}: QaStrategyCandidatesPdfData) => {
  const pdf = new jsPDF('p', 'mm', 'a4');
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let cursorY = 18;

  const ensureSpace = (requiredHeight: number) => {
    if (cursorY + requiredHeight <= pageHeight - margin) return;
    pdf.addPage();
    cursorY = 18;
  };

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(18);
  pdf.text(tr('reports.utils.candidatesTitle'), margin, cursorY);
  cursorY += 9;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(11);
  cursorY = pdfText(
    pdf,
    tr('reports.utils.candidatesMeta', { project: projectName || tr('reports.utils.candidatesProjectFallback'), generated: generatedAt || dayjs().format('YYYY-MM-DD HH:mm') }),
    margin,
    cursorY,
    contentWidth,
  );

  cursorY += 4;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(13);
  pdf.text(tr('reports.utils.summary'), margin, cursorY);
  cursorY += 7;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(11);
  cursorY = pdfText(
    pdf,
    tr('reports.utils.candidatesSummary', { actionable: summary.actionableCount, high: summary.highPriorityCount, covered: summary.coveredCount, percent: summary.suggestedCoveragePercent }),
    margin,
    cursorY,
    contentWidth,
  );
  cursorY = pdfText(
    pdf,
    tr('reports.utils.candidatesDistribution', { ui: summary.uiCount, postman: summary.postmanCount, k6: summary.k6Count, total: summary.total }),
    margin,
    cursorY + 2,
    contentWidth,
  );

  for (const [index, item] of recommendations.entries()) {
    ensureSpace(48);
    cursorY += 6;

    pdf.setDrawColor(226, 232, 240);
    pdf.roundedRect(margin, cursorY, contentWidth, 28, 3, 3);

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(12);
    pdf.text(`${index + 1}. ${item.functionalityName}`, margin + 4, cursorY + 7);

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10);
    cursorY = pdfText(
      pdf,
      tr('reports.utils.candidatesItemMeta', { module: item.module, category: item.recommendedCategory, tool: item.recommendedTool, priority: labelPriority(item.priority, tr), score: item.score }),
      margin + 4,
      cursorY + 13,
      contentWidth - 8,
    );

    cursorY = pdfText(
      pdf,
      tr('reports.utils.candidatesCoverage', { total: item.currentCoverage.totalCases, automated: item.currentCoverage.automatedCases, candidates: item.currentCoverage.candidateCases }),
      margin + 4,
      cursorY + 1,
      contentWidth - 8,
    );

    if (item.reasons.length > 0) {
      cursorY += 3;
      pdf.setFont('helvetica', 'bold');
      pdf.text(tr('reports.utils.reasons'), margin, cursorY);
      pdf.setFont('helvetica', 'normal');
      cursorY = pdfText(pdf, item.reasons.join(' | '), margin + 2, cursorY + 5, contentWidth - 2);
    }

    if (item.relatedTestCases.length > 0) {
      cursorY += 2;
      pdf.setFont('helvetica', 'bold');
      pdf.text(tr('reports.utils.relatedCases'), margin, cursorY);
      pdf.setFont('helvetica', 'normal');
      cursorY = pdfText(
        pdf,
        item.relatedTestCases
          .map(testCase => `${testCase.title}${testCase.automationStatus ? ` (${labelAutomationStatus(testCase.automationStatus, tr)})` : ''}`)
          .join(' | '),
        margin + 2,
        cursorY + 5,
        contentWidth - 2,
      );
    }
  }

  const safeName = (projectName || 'Analisis_Candidatos_QA').replace(/[\\/:*?"<>|]+/g, '_').trim();
  pdf.save(`${safeName || 'Analisis_Candidatos_QA'}_${dayjs().format('YYYYMMDD')}.pdf`);
};
