import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSync } from 'esbuild';
import { chromium } from '@playwright/test';
import { normalizeEvidenceHtml } from '../src/utils/evidenceRichText';
import { isSafeRichImageSrc, sanitizeRichHtml } from '../src/utils/richTextSanitizer';

const PNG = 'data:image/png;base64,aGVsbG8=';

// Vectores hostiles: ninguno puede ejecutar nada ni dejar etiquetas/atributos fuera de la lista blanca.
const malicious: Record<string, string> = {
  imgOnerror: '<img src=x onerror="window.__x=1">',
  realFailure: normalizeEvidenceHtml('Texto &lt;img src=x onerror=&quot;window.__x=1&quot;&gt;'),
  jsHref: '<a href="javascript:window.__x=1">mala</a>',
  jsHrefObfuscated: '<a href="java&#x09;script:window.__x=1">mala</a>',
  dataHref: '<a href="data:text/html,<script>window.__x=1</script>">mala</a>',
  svgOnload: '<svg onload="window.__x=1"><circle/></svg>',
  math: '<math><mi xlink:href="javascript:window.__x=1">x</mi></math>',
  iframeSrcdoc: '<iframe srcdoc="<script>parent.__x=1</script>"></iframe>',
  formInput: '<form action="https://evil.test"><input name="a" value="b"></form>',
  inputText: '<input type="text" onfocus="window.__x=1" autofocus>',
  svgImage: '<img src="data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+">',
  imgSrcset: '<img src="https://x.test/a.png" srcset="javascript:window.__x=1 1x" onload="window.__x=1" alt="a">',
  styleUrl: '<div style="background:url(javascript:window.__x=1)">x</div>',
  tdStyle: '<table><tbody><tr><td style="width:100px;position:fixed;background:url(x)">x</td></tr></tbody></table>',
  idClassName: '<p id="x" class="y" name="z">hola</p>',
  styleTag: '<style>body{display:none}</style><p>x</p>',
  scriptTag: '<script>window.__x=1</script><p>x</p>',
  conditionalComment: '<!--[if IE]><img src=x onerror="window.__x=1"><![endif]--><p>x</p>',
  mxssNoscript: '<noscript><p title="</noscript><img src=x onerror=window.__x=1>">',
  mxssMath: '<math><mtext><table><mglyph><style><img src=x onerror=window.__x=1>',
  mxssSvgStyle: '<svg></p><style><a id="</style><img src=1 onerror=window.__x=1>">',
  httpImage: '<img src="http://evil.test/x.png">',
  relativeImage: '<img src="/uploads/x.png">',
  blobImage: '<img src="blob:https://x.test/1">',
  checkboxHandler: '<input type="checkbox" checked onclick="window.__x=1">',
};

const legit: Record<string, string> = {
  paragraph: '<p>Hola <strong>a</strong> <em>b</em> <s>c</s> <u>d</u> <code>e</code></p>',
  orderedStart: '<ol start="3"><li><p>tres</p></li><li><p>cuatro</p></li></ol>',
  taskList:
    '<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><label><input type="checkbox" checked="checked"><span></span></label><div><p>hecha</p></div></li>' +
    '<li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>pendiente</p></div></li></ul>',
  table:
    '<table style="min-width: 240px"><colgroup><col style="width: 120px"><col style="width: 120px"></colgroup><tbody>' +
    '<tr><th colspan="2" rowspan="1" colwidth="120,120" style="text-align: center"><p>t</p></th></tr>' +
    '<tr><td><p>a</p></td><td style="text-align: right"><p>b</p></td></tr></tbody></table>',
  dataImage: `<p><img src="${PNG}" alt="Evidencia" title="t" width="120" height="80"></p>`,
  cloudinaryImage: '<p><img src="https://res.cloudinary.com/demo/image/upload/v1/x.png" alt="c"></p>',
  httpsLink: '<p><a href="https://example.test/a?b=1&amp;c=2" title="t">enlace</a></p>',
  mailtoLink: '<p><a href="mailto:qa@example.test">correo</a></p>',
  ariaCheckbox: '<ul data-type="taskList"><li data-type="taskItem" data-checked="false"><label><input type="checkbox" aria-label="Completar tarea: x"><span></span></label><div><p>x</p></div></li></ul>',
  ariaOther: '<p aria-label="a">a</p><span aria-label="b" aria-hidden="true">b</span><img src="https://x.test/a.png" aria-label="c">',
  headings: '<h2>Titulo</h2><blockquote><p>cita</p></blockquote><pre><code>x &lt; y</code></pre><hr>',
};

async function inBrowser<T>(t: test.TestContext, run: (page: import('@playwright/test').Page) => Promise<T>) {
  const script = buildSync({
    stdin: {
      contents: `import { sanitizeRichHtml } from './src/utils/richTextSanitizer'; globalThis.richTest = { sanitizeRichHtml };`,
      resolveDir: process.cwd(), loader: 'ts',
    },
    bundle: true, write: false, format: 'iife', platform: 'browser',
  }).outputFiles[0].text;
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
  } catch (error) {
    t.skip(`Chromium no disponible: ${error instanceof Error ? error.message : error}`);
    return undefined;
  }
  try {
    const page = await browser.newPage();
    await page.setContent('<!doctype html><html><body></body></html>');
    await page.addScriptTag({ content: script });
    return await run(page);
  } finally {
    await browser.close();
  }
}

type Outcome = { name: string; out: string; again: string; sentinel: unknown; violations: string[] };

async function runCases(page: import('@playwright/test').Page, cases: Record<string, string>): Promise<Outcome[]> {
  return page.evaluate(async input => {
    const w = globalThis as any;
    const results = [];
    for (const [name, html] of Object.entries(input)) {
      w.__x = undefined;
      const out = w.richTest.sanitizeRichHtml(html) as string;
      const again = w.richTest.sanitizeRichHtml(out) as string;
      // Se inserta en el documento real: si algo fuera ejecutable, el centinela cambiaría.
      const host = document.createElement('div');
      host.innerHTML = out;
      document.body.appendChild(host);
      await new Promise(resolve => setTimeout(resolve, 60));
      const violations: string[] = [];
      for (const el of Array.from(host.querySelectorAll('*'))) {
        const tag = el.tagName.toLowerCase();
        if (['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'form', 'noscript', 'template'].includes(tag)) violations.push(`tag:${tag}`);
        for (const attr of Array.from(el.attributes)) {
          if (/^on/i.test(attr.name) || ['srcset', 'id', 'class', 'name', 'action', 'formaction'].includes(attr.name)) violations.push(`attr:${tag}[${attr.name}]`);
          if (attr.name.startsWith('data-') && !['data-type', 'data-checked'].includes(attr.name)) violations.push(`attr:${tag}[${attr.name}]`);
        }
        if (tag === 'a' && el.hasAttribute('href') && !/^(https?:|mailto:|tel:)/i.test(el.getAttribute('href') || '')) violations.push('a-href');
        if (tag === 'img' && !/^(data:image\/(png|jpeg|jpg|gif|webp);base64,|https:\/\/)/.test(el.getAttribute('src') || '')) violations.push('img-src');
        if (tag === 'input' && (el.getAttribute('type') !== 'checkbox' || !el.hasAttribute('disabled'))) violations.push('input');
        if (el.hasAttribute('style') && !['table', 'col', 'td', 'th'].includes(tag)) violations.push(`style:${tag}`);
      }
      if (/<!--/.test(out)) violations.push('comment');
      host.remove();
      results.push({ name, out, again, sentinel: w.__x, violations });
    }
    return results;
  }, cases) as Promise<Outcome[]>;
}

test('sin DOM el saneado devuelve texto escapado, nunca HTML crudo', () => {
  const out = sanitizeRichHtml('<img src=x onerror=1>');
  assert.equal(out, '&lt;img src=x onerror=1&gt;');
  assert.ok(!out.includes('<'));
  assert.equal(sanitizeRichHtml('"a" & \'b\''), '&quot;a&quot; &amp; &#39;b&#39;');
  assert.equal(sanitizeRichHtml(null), '');
  assert.equal(sanitizeRichHtml(undefined), '');
  assert.equal(sanitizeRichHtml(''), '');
});

test('isSafeRichImageSrc solo acepta data URL raster en base64 o https sin credenciales', () => {
  for (const good of [
    PNG,
    'data:image/jpeg;base64,/9j/4AAQ+Z==',
    'data:image/jpg;base64,aGVsbG8=',
    'data:image/gif;base64,aGVsbG8=',
    'data:image/webp;base64,aGVsbG8=',
    'https://res.cloudinary.com/demo/image/upload/x.png',
    'https://x.test/a.png?b=1&c=2',
  ]) {
    assert.equal(isSafeRichImageSrc(good), true, good);
  }
  for (const bad of [
    '',
    'data:image/svg+xml;base64,aGVsbG8=',
    'data:image/png;base64,aGVs bG8=',
    'data:image/png;base64,aGVsbG8=" onerror="x',
    'data:text/html;base64,aGVsbG8=',
    'data:image/png,aGVsbG8=',
    'http://x.test/a.png',
    'javascript:alert(1)',
    'blob:https://x.test/1',
    '/uploads/a.png',
    'a.png',
    '//x.test/a.png',
    'https://user:pass@x.test/a.png',
    'https://user@x.test/a.png',
    ' https://x.test/a.png',
    'https://x.test/a.png" onerror="x',
    'ftp://x.test/a.png',
  ]) {
    assert.equal(isSafeRichImageSrc(bad), false, bad);
  }
  assert.equal(isSafeRichImageSrc(undefined as unknown as string), false);
});

test('en un navegador real los vectores hostiles quedan neutralizados y no ejecutan nada', async t => {
  const results = await inBrowser(t, page => runCases(page, malicious));
  if (!results) return;
  const byName = Object.fromEntries(results.map(r => [r.name, r]));
  for (const r of results) {
    assert.equal(r.sentinel, undefined, `${r.name}: se ejecutó código`);
    assert.deepEqual(r.violations, [], `${r.name}: ${r.out}`);
    assert.equal(r.again, r.out, `${r.name}: no es idempotente`);
    assert.ok(!/onerror|onload|onfocus|onclick|javascript:/i.test(r.out.replace(/&lt;[^]*?&gt;/g, '')), `${r.name}: ${r.out}`);
  }
  // La cadena del fallo real queda como texto inerte, no como una imagen.
  assert.ok(!byName.realFailure.out.includes('<img'));
  assert.ok(byName.realFailure.out.includes('Texto'));
  assert.equal(byName.imgOnerror.out, '');
  // srcset/onload se quitan; queda solo src y alt.
  assert.equal(byName.imgSrcset.out, '<img src="https://x.test/a.png" alt="a">');
  // En la celda solo sobrevive width.
  assert.match(byName.tdStyle.out, /<td style="width: 100px">/);
  assert.ok(!/position|background/.test(byName.tdStyle.out));
  assert.equal(byName.idClassName.out, '<p>hola</p>');
  assert.equal(byName.styleTag.out, '<p>x</p>');
  assert.equal(byName.scriptTag.out, '<p>x</p>');
  assert.equal(byName.conditionalComment.out, '<p>x</p>');
  // Enlaces peligrosos pierden el href y conservan el texto.
  assert.equal(byName.jsHref.out, '<a>mala</a>');
  assert.equal(byName.dataHref.out, '<a>mala</a>');
  // Un checkbox suelto queda bloqueado y sin manejador.
  assert.equal(byName.checkboxHandler.out, '<input type="checkbox" checked="" disabled="">');
  assert.equal(byName.inputText.out, '');
  assert.equal(byName.svgImage.out, '');
  assert.equal(byName.httpImage.out, '');
  assert.equal(byName.relativeImage.out, '');
  assert.equal(byName.blobImage.out, '');
});

test('en un navegador real el contenido legítimo del editor se conserva', async t => {
  const results = await inBrowser(t, page => runCases(page, legit));
  if (!results) return;
  const by = Object.fromEntries(results.map(r => [r.name, r]));
  for (const r of results) {
    assert.equal(r.sentinel, undefined);
    assert.deepEqual(r.violations, [], `${r.name}: ${r.out}`);
    assert.equal(r.again, r.out, `${r.name}: no es idempotente`);
  }
  // aria-label solo se conserva en el checkbox; en cualquier otra etiqueta se elimina.
  assert.match(by.ariaCheckbox.out, /<input type="checkbox" aria-label="Completar tarea: x" disabled="">/);
  assert.equal(by.ariaOther.out, '<p>a</p><span>b</span><img src="https://x.test/a.png">');
  assert.equal(by.paragraph.out, legit.paragraph);
  assert.equal(by.orderedStart.out, legit.orderedStart);
  assert.equal(by.headings.out, legit.headings);
  assert.equal(by.dataImage.out, legit.dataImage);
  assert.equal(by.cloudinaryImage.out, legit.cloudinaryImage);
  // Lista de tareas: estructura y data-* intactos, checked conservado y disabled añadido.
  assert.equal(
    by.taskList.out,
    '<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><label><input type="checkbox" checked="" disabled=""><span></span></label><div><p>hecha</p></div></li>' +
      '<li data-type="taskItem" data-checked="false"><label><input type="checkbox" disabled=""><span></span></label><div><p>pendiente</p></div></li></ul>',
  );
  // Tabla: colgroup/col, colspan/rowspan/colwidth y estilos permitidos.
  assert.match(by.table.out, /<table style="min-width: 240px">/);
  assert.match(by.table.out, /<col style="width: 120px">/);
  assert.match(by.table.out, /<th colspan="2" rowspan="1" colwidth="120,120" style="text-align: center">/);
  assert.match(by.table.out, /<td style="text-align: right">/);
  // Enlaces: target y rel forzados.
  assert.equal(
    by.httpsLink.out,
    '<p><a href="https://example.test/a?b=1&amp;c=2" title="t" target="_blank" rel="noopener noreferrer nofollow">enlace</a></p>',
  );
  assert.equal(
    by.mailtoLink.out,
    '<p><a href="mailto:qa@example.test" target="_blank" rel="noopener noreferrer nofollow">correo</a></p>',
  );
});
