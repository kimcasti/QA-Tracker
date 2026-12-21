import { tr } from '../../../i18n/format';

export function buildTestRunDeletionDetail(caseCount?: number | null): string {
  if (typeof caseCount === 'number' && Number.isFinite(caseCount) && caseCount > 0) {
    return caseCount === 1
      ? tr('execution.deletion.detailOne')
      : tr('execution.deletion.detailMany', { count: caseCount });
  }
  return tr('execution.deletion.detailNone');
}
