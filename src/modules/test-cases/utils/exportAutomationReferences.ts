import { AutomationStatus, deriveAutomationStatus, type TestCase, type Functionality } from '../../../types';
import type { AutomationImportHistoryRecord } from '../../automation-import-history/types/model';
import { tr } from '../../../i18n/format';

const normalize = (value?: string) => (value || '').trim().toLowerCase();

export function buildAutomationReferenceRows(
  projectId: string,
  cases: TestCase[],
  functionalities: Pick<Functionality, 'id' | 'name' | 'module'>[],
  history: AutomationImportHistoryRecord[],
) {
  const automated = cases.filter(item => item.projectId === projectId && deriveAutomationStatus(item) === AutomationStatus.AUTOMATED);
  const functionalityById = new Map(functionalities.map(item => [item.id, item]));
  const referenceCounts = new Map<string, number>();
  for (const item of automated) {
    const reference = normalize(item.automationReference);
    if (reference) referenceCounts.set(reference, (referenceCounts.get(reference) || 0) + 1);
  }
  const matches = new Map<string, { date: string; result: string; run: string }>();
  for (const entry of [...history].filter(item => item.projectId === projectId)
    .sort((a, b) => b.importedAt.localeCompare(a.importedAt))) {
    for (const match of entry.matchedCases) {
      const key = JSON.stringify([match.testCaseId, normalize(match.reference)]);
      if (!matches.has(key)) matches.set(key, { date: entry.importedAt, result: match.status, run: entry.testRunTitle });
    }
  }
  return automated.map(item => {
    const reference = normalize(item.automationReference);
    const match = matches.get(JSON.stringify([item.id, reference]));
    const duplicated = (referenceCounts.get(reference) || 0) > 1;
    const functionality = functionalityById.get(item.functionalityId);
    return {
      [tr('planning.autoRefs.col.caseId')]: item.id,
      [tr('planning.autoRefs.col.module')]: functionality?.module || '',
      [tr('planning.autoRefs.col.functionality')]: functionality?.name || item.functionalityId,
      [tr('planning.autoRefs.col.case')]: item.title,
      [tr('planning.autoRefs.col.tool')]: item.automationTool || '',
      [tr('planning.autoRefs.col.reference')]: item.automationReference || '',
      [tr('planning.autoRefs.col.owner')]: item.automationOwner || '',
      [tr('planning.autoRefs.col.match')]: !reference ? tr('planning.autoRefs.noReference') : match ? tr('planning.autoRefs.matchRecorded') : tr('planning.autoRefs.noMatchRecorded'),
      [tr('planning.autoRefs.col.duplicated')]: duplicated ? tr('planning.autoRefs.yes') : tr('planning.autoRefs.no'),
      [tr('planning.autoRefs.col.action')]: !reference ? tr('planning.autoRefs.action.register')
        : duplicated ? tr('planning.autoRefs.action.review')
        : !match ? tr('planning.autoRefs.action.compare') : '',
      [tr('planning.autoRefs.col.lastDate')]: match?.date || '',
      [tr('planning.autoRefs.col.lastRun')]: match?.run || '',
      [tr('planning.autoRefs.col.lastResult')]: match?.result || '',
    };
  });
}

export async function downloadAutomationReferences(
  projectId: string,
  cases: TestCase[],
  functionalities: Pick<Functionality, 'id' | 'name' | 'module'>[],
  history: AutomationImportHistoryRecord[],
  scopeName: string,
) {
  const XLSX = await import('xlsx');
  const rows = buildAutomationReferenceRows(projectId, cases, functionalities, history);
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.json_to_sheet(rows);
  sheet['!cols'] = [20, 25, 35, 55, 18, 80, 25, 25, 22, 80, 28, 40, 25].map(wch => ({ wch }));
  sheet['!autofilter'] = { ref: sheet['!ref'] || 'A1:M1' };
  XLSX.utils.book_append_sheet(workbook, sheet, tr('planning.autoRefs.sheet.references'));
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    [tr('planning.autoRefs.criteria.criterion'), tr('planning.autoRefs.criteria.description')],
    [tr('planning.autoRefs.criteria.scope'), tr('planning.autoRefs.criteria.scopeText')],
    [tr('planning.autoRefs.matchRecorded'), tr('planning.autoRefs.criteria.matchRecordedText')],
    [tr('planning.autoRefs.noMatchRecorded'), tr('planning.autoRefs.criteria.noMatchText')],
    [tr('planning.autoRefs.noReference'), tr('planning.autoRefs.criteria.noReferenceText')],
    [tr('planning.autoRefs.col.duplicated'), tr('planning.autoRefs.criteria.duplicatedText')],
    [tr('planning.autoRefs.col.lastDate'), tr('planning.autoRefs.criteria.lastDateText')],
  ]), tr('planning.autoRefs.sheet.criteria'));
  const safeName = scopeName.replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').replace(/[. ]+$/g, '').slice(0, 100) || tr('planning.autoRefs.defaultName');
  XLSX.writeFile(workbook, tr('planning.autoRefs.fileName', { name: safeName }));
}
