import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

// Guardia de código fuente: pintar HTML solo con dangerouslySetInnerHTML / innerHTML / insertAdjacentHTML / document.write
// desde los archivos de esta lista blanca. Cualquier sumidero nuevo debe usar <RichTextContent> (que pasa por
// sanitizeRichHtml) o añadirse aquí con una razón revisada.
const ALLOWED: Record<string, string> = {
  'src/components/RichTextContent.tsx': 'único componente que pinta HTML enriquecido; siempre pasa por sanitizeRichHtml',
  'src/modules/observations/components/ObservationDetailDrawer.tsx': 'usa sanitizeObservationHtml (lista blanca propia)',
  'src/modules/canvas/components/CanvasBoard.tsx': 'usa sanitizeCanvasNoteHtml',
  'src/modules/canvas/CanvasWorkspace.tsx': 'usa sanitizeCanvasNoteHtml en cada asignación',
  // Dos usos: innerHTML sobre un <textarea> (solo decodifica entidades; no crea elementos) y
  // document.write en printReportCapture, que hoy no tiene llamadores pero interpola `title` SIN escapar.
  // Pendiente: escapar `title` o borrar la función antes de volver a usarla.
  'src/utils/reportUtils.ts': 'innerHTML sobre <textarea> (inerte) y document.write de printReportCapture (sin llamadores; title sin escapar)',
  'src/utils/testRunPdfLayout.ts': 'innerHTML sobre un <textarea> (solo decodifica entidades; no crea elementos)',
  'src/modules/plans/services/billingService.ts': 'cadena HTML estática en la ventana emergente, sin datos de usuario',
  'src/components/evidenceEditableImage.ts': 'icono SVG constante dentro del botón del editor',
  'src/modules/observations/embed/loader.ts': 'insertAdjacentHTML con un icono SVG constante',
};

const root = resolve(process.cwd());
const SINK = /dangerouslySetInnerHTML|\.innerHTML\s*=(?!=)|insertAdjacentHTML|document\.write\s*\(/;

function collect(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return collect(path);
    return /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

function sinkLines(file: string): string[] {
  return readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .filter(line => !/^\s*(\/\/|\/\*|\*)/.test(line))
    .filter(line => SINK.test(line));
}

const withSinks = new Map<string, string[]>();
for (const file of collect(join(root, 'src'))) {
  const lines = sinkLines(file);
  if (lines.length) withSinks.set(relative(root, file).replaceAll('\\', '/'), lines);
}

test('ningún archivo nuevo pinta HTML sin pasar por la lista blanca revisada', () => {
  const unexpected = [...withSinks.keys()].filter(file => !(file in ALLOWED));
  assert.deepEqual(unexpected, [], 'Usa <RichTextContent> en lugar de dangerouslySetInnerHTML/innerHTML.');
});

test('la lista blanca no tiene entradas obsoletas', () => {
  const stale = Object.keys(ALLOWED).filter(file => !withSinks.has(file));
  assert.deepEqual(stale, []);
});

test('RichTextContent solo inyecta HTML saneado', () => {
  const source = readFileSync(join(root, 'src/components/RichTextContent.tsx'), 'utf8');
  assert.match(source, /sanitizeRichHtml\(normalizeEvidenceHtml\(/);
  assert.equal((source.match(/__html:/g) || []).length, 1);
  assert.match(source, /__html: html/);
});

test('los sumideros de observaciones y canvas inyectan solo salida de su saneador', () => {
  const checks: Array<[string, RegExp]> = [
    ['src/modules/observations/components/ObservationDetailDrawer.tsx', /sanitizeObservationHtml/],
    ['src/modules/canvas/components/CanvasBoard.tsx', /__html: sanitizeCanvasNoteHtml\(/],
    ['src/modules/canvas/CanvasWorkspace.tsx', /innerHTML = sanitizeCanvasNoteHtml\(/],
  ];
  for (const [file, pattern] of checks) {
    assert.match(readFileSync(join(root, file), 'utf8'), pattern, file);
  }
});
