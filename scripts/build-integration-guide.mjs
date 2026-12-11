import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(root, 'docs', 'guia-integracion-widget.html');
const output = resolve(root, 'src', 'modules', 'observations', 'assets', 'guia-integracion-widget.pdf');
const fieldsOutput = resolve(root, 'src', 'modules', 'observations', 'assets', 'guia-integracion-widget.fields.json');
const FIELD_NAMES = ['project', 'appName', 'qaUrl', 'apiUrl', 'key', 'scriptTag', 'generatedAt'];
const PX_TO_PT = 0.75;
const MM_TO_PT = 72 / 25.4;
const round2 = n => Math.round(n * 100) / 100;

/** Mide las casillas data-fill relativas al contenedor .conn, en puntos PDF con origen arriba-izquierda. */
async function measureFields(page) {
  const raw = await page.evaluate(() => {
    const conn = document.querySelector('.conn[data-fill-page]');
    if (!conn) return null;
    const base = conn.getBoundingClientRect();
    const fields = {};
    for (const el of conn.querySelectorAll('[data-fill]')) {
      const r = el.getBoundingClientRect();
      fields[el.getAttribute('data-fill')] = { x: r.left - base.left, y: r.top - base.top, width: r.width, height: r.height };
    }
    return { page: Number(conn.getAttribute('data-fill-page')), origin: conn.getAttribute('data-origin-mm'), fields };
  });
  if (!raw) throw new Error('No se encontró el contenedor .conn[data-fill-page]');
  const [ox, oy] = (raw.origin || '').split(',').map(Number);
  if (!Number.isFinite(ox) || !Number.isFinite(oy)) throw new Error('data-origin-mm inválido');
  const missing = FIELD_NAMES.filter(name => !raw.fields[name]);
  if (missing.length) throw new Error(`Faltan casillas data-fill: ${missing.join(', ')}`);
  const fields = {};
  for (const name of FIELD_NAMES) {
    const f = raw.fields[name];
    fields[name] = {
      x: round2(ox * MM_TO_PT + f.x * PX_TO_PT),
      y: round2(oy * MM_TO_PT + f.y * PX_TO_PT),
      width: round2(f.width * PX_TO_PT),
      height: round2(f.height * PX_TO_PT),
    };
  }
  return { page: raw.page, fields };
}

async function main() {
  mkdirSync(dirname(output), { recursive: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(source).href, { waitUntil: 'load' });
    const layout = await measureFields(page);
    writeFileSync(fieldsOutput, `${JSON.stringify(layout, null, 2)}\n`);
    await page.pdf({
      path: output,
      preferCSSPageSize: true,
      printBackground: true,
      displayHeaderFooter: false,
      tagged: true,
      outline: true,
    });
  } finally {
    await browser.close();
  }
  console.log(`PDF generado: ${output} (${statSync(output).size} bytes)`);
}

main().catch(error => {
  console.error('No se pudo generar la guía:', error);
  process.exit(1);
});
