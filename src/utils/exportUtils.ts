import { RegressionCycle } from '../types';
import { tr } from '../i18n/format';
import { labelTestResult } from '../i18n/labels';

export const exportCycleToCSV = (cycle: RegressionCycle) => {
  const headers = [
    tr('reports.utils.colId'),
    tr('reports.csv.colModule'),
    tr('reports.utils.colFunctionality'),
    tr('reports.utils.colExecuted'),
    tr('reports.utils.colDate'),
    tr('reports.utils.colResult'),
    tr('reports.utils.colEvidence'),
  ];
  
  const rows = cycle.executions.map(ex => [
    ex.functionalityId,
    ex.module,
    ex.functionalityName,
    ex.executed ? tr('reports.csv.yes') : tr('reports.csv.no'),
    ex.date || '—',
    labelTestResult(ex.result, tr),
    ex.evidence || ''
  ]);

  const csvContent = [
    headers.join(','),
    ...rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
  ].join('\n');

  const blob = new Blob(["\ufeff", csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `${tr('reports.utils.fileReport')}_${cycle.cycleId}_${cycle.date}.csv`);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};
