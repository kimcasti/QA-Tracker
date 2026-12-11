import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSync } from 'esbuild';
import { chromium } from '@playwright/test';
import { isSafeScreenshotSrc, sanitizeObservationHtml } from '../src/modules/observations/utils/observationHtml';

const hostile =
  '<p onclick="alert(1)">Hola <strong>mundo</strong></p><script>alert(1)</script>' +
  '<a href="javascript:alert(1)">mala</a><a href="https://ok.test/x" style="color:red">buena</a>' +
  '<img src="http://evil.test/x.png" onerror="alert(1)">' +
  '<img src="https://evil.example/x.png">' +
  '<img src="https://res.cloudinary.com/demo/image/upload/x.png">' +
  '<img src="https://res.cloudinary.com.evil.example/x.png">' +
  '<img src="data:image/png;base64,aGVsbG8=" alt="cap">' +
  '<ul><li data-type="taskItem" data-checked="true"><input type="checkbox" checked onclick="x()">tarea</li></ul>' +
  '<svg><a onmouseover="alert(1)">s</a></svg><iframe src="https://x.test"></iframe><form><input name="a"></form>';

test('sin DOM el saneado falla cerrado devolviendo texto escapado', () => {
  const out = sanitizeObservationHtml(hostile);
  assert.ok(!out.includes('<'));
  assert.ok(!out.includes('>'));
  assert.equal(sanitizeObservationHtml(out), out);
});

test('solo se acepta como captura un data URL png, jpeg o webp', () => {
  assert.equal(isSafeScreenshotSrc('data:image/png;base64,aGVsbG8='), true);
  assert.equal(isSafeScreenshotSrc('data:image/webp;base64,aGVsbG8='), true);
  assert.equal(isSafeScreenshotSrc('data:image/svg+xml;base64,aGVsbG8='), false);
  assert.equal(isSafeScreenshotSrc('https://x.test/a.png'), false);
  assert.equal(isSafeScreenshotSrc(null), false);
});

test('en un navegador real el saneado aplica la lista blanca', async t => {
  const script = buildSync({
    stdin: {
      contents: `import { sanitizeObservationHtml } from './src/modules/observations/utils/observationHtml'; globalThis.obsTest = { sanitizeObservationHtml };`,
      resolveDir: process.cwd(), loader: 'ts',
    },
    bundle: true, write: false, format: 'iife',
  }).outputFiles[0].text;
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
  } catch (error) {
    t.skip(`Chromium no disponible: ${error instanceof Error ? error.message : error}`);
    return;
  }
  try {
    const page = await browser.newPage();
    await page.addScriptTag({ content: script });
    const result = await page.evaluate(html => {
      const out = (globalThis as any).obsTest.sanitizeObservationHtml(html) as string;
      const root = document.createElement('div');
      root.innerHTML = out;
      return {
        out,
        forbidden: root.querySelectorAll('script,svg,iframe,form,[onclick],[onerror],[onmouseover],[style]').length,
        hrefs: [...root.querySelectorAll('a')].map(a => a.getAttribute('href')),
        rel: root.querySelector('a[href]')?.getAttribute('rel'),
        target: root.querySelector('a[href]')?.getAttribute('target'),
        imgs: [...root.querySelectorAll('img')].map(img => img.getAttribute('src')),
        checkbox: root.querySelector('input')?.outerHTML,
        liType: root.querySelector('li')?.getAttribute('data-type'),
        hasStrong: Boolean(root.querySelector('strong')),
        hasList: Boolean(root.querySelector('ul li')),
      };
    }, hostile);
    assert.equal(result.forbidden, 0);
    assert.ok(!result.out.includes('alert(1)') || !result.out.includes('<script'));
    assert.deepEqual(result.hrefs, [null, 'https://ok.test/x']);
    assert.equal(result.rel, 'noopener noreferrer');
    assert.equal(result.target, '_blank');
    assert.deepEqual(result.imgs, [
      'https://res.cloudinary.com/demo/image/upload/x.png',
      'data:image/png;base64,aGVsbG8=',
    ]);
    assert.match(result.checkbox ?? '', /disabled/);
    assert.match(result.checkbox ?? '', /type="checkbox"/);
    assert.equal(result.liType, 'taskItem');
    assert.ok(result.hasStrong);
    assert.ok(result.hasList);
  } finally {
    await browser.close();
  }
});
