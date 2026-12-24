import type { ImportedFunctionalityRow } from './functionalityImportColumns';

export function isSpreadsheetImportFile(fileName: string) {
  return /\.(xlsx|xls|csv)$/i.test(fileName);
}

const isRecord = (value: unknown): value is ImportedFunctionalityRow =>
  typeof value === 'object' && value !== null;

// Número de fila tal como se ve en un editor (la 1 es la cabecera).
function withRowNumber(row: ImportedFunctionalityRow, index: number) {
  if (!('__rowNum__' in row)) Object.defineProperty(row, '__rowNum__', { value: index + 1 });
  return row;
}

/** `.txt`: JSON o, si no lo es, CSV simple separado por comas. */
function parseTextRows(text: string): ImportedFunctionalityRow[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    const lines = text.split('\n');
    const headers = lines[0].split(',').map(header => header.trim());
    return lines
      .slice(1)
      .map((line, lineIndex) => ({ line, lineIndex }))
      .filter(({ line }) => line.trim())
      .map(({ line, lineIndex }) => {
        const values = line.split(',').map(value => value.trim());
        const row: ImportedFunctionalityRow = {};
        headers.forEach((header, index) => (row[header] = values[index]));
        return withRowNumber(row, lineIndex);
      });
  }

  if (!Array.isArray(parsed)) return [];
  return parsed.map((row, index) => (isRecord(row) ? withRowNumber(row, index) : null)).filter(isRecord);
}

/**
 * El texto de un CSV en UTF-8 (con o sin BOM; `TextDecoder` lo quita). `null` si no lo es, como el
 * CSV clásico de Excel (Windows-1252): SheetJS lee bien sus bytes, pero no los de UTF-8 sin BOM.
 */
function decodeUtf8(content: ArrayBuffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(content);
  } catch {
    return null;
  }
}

/** Filas del archivo elegido: de las hojas de cálculo solo se lee la primera hoja. */
export async function parseFunctionalityImportFile(
  content: ArrayBuffer | string,
  fileName: string,
): Promise<ImportedFunctionalityRow[]> {
  if (isSpreadsheetImportFile(fileName)) {
    const XLSX = await import('xlsx');
    // `raw`: en CSV el texto llega tal cual; si no, SheetJS lee las fechas como mes/día y les resta horas.
    const bytes = content as ArrayBuffer;
    const csvText = /\.csv$/i.test(fileName) ? decodeUtf8(bytes) : null;
    const workbook =
      csvText === null
        ? XLSX.read(new Uint8Array(bytes), { type: 'array', raw: true })
        : XLSX.read(csvText, { type: 'string', raw: true });
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];
    return XLSX.utils.sheet_to_json<ImportedFunctionalityRow>(worksheet, { defval: '' });
  }

  return /\.txt$/i.test(fileName) ? parseTextRows(content as string) : [];
}
