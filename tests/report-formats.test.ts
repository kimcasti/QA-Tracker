import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { REPORT_FORMATS, getReportFormatsLabel } from '../src/utils/reportFormats';

test('only the formats that exist are announced per report', () => {
  assert.equal(getReportFormatsLabel('QA_STATUS_SUMMARY'), 'PDF');
  assert.equal(getReportFormatsLabel('QA_PROGRESS_REPORT'), 'PDF');
  assert.equal(getReportFormatsLabel('PROJECT_STATUS_REPORT'), 'PDF');
  assert.equal(getReportFormatsLabel('DELIVERY_UNIT_PROGRESS_REPORT'), 'PDF / WORD');
  for (const formats of Object.values(REPORT_FORMATS)) assert.equal(formats.includes('EXCEL'), false);
});

test('the report cards take their formats from the single constant', () => {
  const source = readFileSync('src/components/Reports.tsx', 'utf8');
  assert.equal(/format=\{canExport \? "/.test(source), false);
  assert.equal((source.match(/getReportFormatsLabel\('/g) || []).length, 4);
  // Word only exists for the delivery unit report; there is no Excel export in Reports.
  assert.equal((source.match(/handleExportWord/g) || []).length >= 2, true);
  assert.equal(/xlsx|Exportar Excel/i.test(source), false);
});
