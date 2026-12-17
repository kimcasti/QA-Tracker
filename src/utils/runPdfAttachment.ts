import type { Functionality, TestCase, TestRun } from '../types';
import { buildExploratoryRunPdf, exploratoryRunPdfFileName, shouldUseExploratoryReport } from './exploratoryRunPdf';
import { buildTestRunPdf, testRunPdfFileName } from './reportUtils';

/** The same report the download produces, as a Blob with the same file name. */
export async function buildRunPdfBlob(
  run: TestRun,
  { functionalities, testCases }: { functionalities: Functionality[]; testCases: TestCase[] },
) {
  if (shouldUseExploratoryReport(run)) {
    const pdf = await buildExploratoryRunPdf({ testRun: run, functionalities });
    return { blob: pdf.output('blob') as Blob, fileName: exploratoryRunPdfFileName(run) };
  }
  const pdf = await buildTestRunPdf({
    testRun: run, results: run.results, functionalities, testCases, publicUatSession: run.publicUatSession,
  });
  return { blob: pdf.output('blob') as Blob, fileName: testRunPdfFileName(run) };
}
