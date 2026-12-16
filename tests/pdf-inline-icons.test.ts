import test from 'node:test';
import assert from 'node:assert/strict';
import { jsPDF } from 'jspdf';
import { normalizePdfEvidenceBody } from '../src/utils/pdfEvidenceText';
import { clearPdfIconCache, hasUnsupportedGraphemes, isColourEmoji, isPdfSupportedGrapheme, splitGraphemes } from '../src/utils/pdfInlineIcons';
import { TestRunPdfLayout } from '../src/utils/testRunPdfLayout';

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAMAAAABCAIAAACUgoPjAAAADklEQVR4nGP4z8DAAMYADvsC/gkcFjQAAAAASUVORK5CYII=';
const withFakeCanvas = async (run: () => Promise<void> | void, fail = false) => {
  const global = globalThis as any;
  const previous = global.document;
  clearPdfIconCache();
  global.document = { createElement: () => {
    let width = 0;
    return { get width() { return width; }, set width(value: number) { width = value; }, height: 0,
      getContext: () => fail ? null : ({ measureText: () => ({ width: 96 }), fillText() {} }), toDataURL: () => png };
  } };
  try { await run(); } finally { global.document = previous; clearPdfIconCache(); }
};

test('graphemes keep ZWJ sequences, variation selectors and flags together', () => {
  assert.deepEqual(splitGraphemes('a👨‍💻⚠️🇨🇴b'), ['a', '👨‍💻', '⚠️', '🇨🇴', 'b']);
  assert.ok(isPdfSupportedGrapheme('é') && isPdfSupportedGrapheme('ñ') && isPdfSupportedGrapheme('“'));
  assert.ok(!isPdfSupportedGrapheme('✅') && !isPdfSupportedGrapheme('✓') && !isPdfSupportedGrapheme('📌'));
  assert.ok(isColourEmoji('✅') && isColourEmoji('⚠️') && !isColourEmoji('✓') && !isColourEmoji('★'));
  assert.ok(hasUnsupportedGraphemes('Hecho ✅') && !hasUnsupportedGraphemes('Acción: canción ≥'.replace('≥', '>')));
});

test('without the option the normalisation is unchanged; with it icons survive', () => {
  assert.equal(normalizePdfEvidenceBody('Listo ✅ ⚠️ 📌'), 'Listo [Verificado] [Advertencia] [U+1F4CC]');
  assert.equal(normalizePdfEvidenceBody('Listo ✅ ⚠️ 📌', { keepIcons: true }), 'Listo ✅ ⚠️ 📌');
  assert.equal(normalizePdfEvidenceBody('👨‍💻 x', { keepIcons: true }), '👨‍💻 x');
});

test('layout draws each distinct icon once, inside the margins, and wraps counting their width', async () => {
  await withFakeCanvas(() => {
    const pdf = new jsPDF('p', 'mm', 'a4');
    const layout = new TestRunPdfLayout(pdf, 'Informe ✅');
    const draws: Array<{ x: number; w: number }> = [];
    const original = pdf.addImage.bind(pdf);
    (pdf as any).addImage = (...args: any[]) => { draws.push({ x: args[2], w: args[4] }); return (original as any)(...args); };
    layout.text(`${'palabra ✅ '.repeat(40)}fin 📌`);
    layout.finish();
    assert.ok(draws.length > 40);
    for (const draw of draws) assert.ok(draw.x + draw.w <= 16 + 178 + 0.5 && draw.x >= 15, `icon inside margins ${draw.x}+${draw.w}`);
    const out = pdf.output();
    assert.ok(!out.includes('[U+') && !out.includes('[Verificado]'));
    assert.equal(Object.keys((pdf.internal as any).collections.addImage_images).length, 2, '✅ and 📌 embedded once each');
  });
});

test('without canvas, or when drawing fails, the text fallback is used and nothing throws', async () => {
  const plain = new jsPDF('p', 'mm', 'a4');
  const layout = new TestRunPdfLayout(plain, 'x');
  layout.text('Listo ✅ y ⚠️ y 📌');
  assert.ok(plain.output().includes('Listo [Verificado] y [Advertencia] y [U+1F4CC]'));
  await withFakeCanvas(() => {
    const pdf = new jsPDF('p', 'mm', 'a4');
    new TestRunPdfLayout(pdf, 'x').text('Listo ✅ y 📌 fin');
    assert.ok(pdf.output().includes('[Verificado]') && pdf.output().includes('[U+1F4CC]'));
  }, true);
});

test('header and footer stay grey, with or without an icon in the title', async () => {
  const colours = async (title: string) => {
    const pdf = new jsPDF('p', 'mm', 'a4');
    new TestRunPdfLayout(pdf, title).finish();
    return pdf.output();
  };
  const grey = '0.392 0.455 0.545 rg';
  assert.ok((await colours('Simple')).includes(grey));
  await withFakeCanvas(async () => { assert.ok((await colours('Con ✅ icono')).includes(grey)); });
});
