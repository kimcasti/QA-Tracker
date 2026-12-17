export type ReportFormatVariant =
  | 'QA_STATUS_SUMMARY'
  | 'QA_PROGRESS_REPORT'
  | 'PROJECT_STATUS_REPORT'
  | 'DELIVERY_UNIT_PROGRESS_REPORT';

/**
 * Formatos de salida que existen de verdad en cada reporte (botones de `Reports.tsx`).
 * Los cuatro se imprimen o guardan como PDF desde el navegador; solo «Progreso por Unidad»
 * tiene además exportación a Word (.docx). No hay exportación a Excel en ningún reporte.
 */
export const REPORT_FORMATS: Record<ReportFormatVariant, readonly string[]> = {
  QA_STATUS_SUMMARY: ['PDF'],
  QA_PROGRESS_REPORT: ['PDF'],
  PROJECT_STATUS_REPORT: ['PDF'],
  DELIVERY_UNIT_PROGRESS_REPORT: ['PDF', 'WORD'],
};

export function getReportFormatsLabel(variant: ReportFormatVariant): string {
  return REPORT_FORMATS[variant].join(' / ');
}
