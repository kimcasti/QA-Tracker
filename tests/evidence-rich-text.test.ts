import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractFirstSafeImageSrc, mergeEvidenceContentWithImage, normalizeEvidenceHtml } from '../src/utils/evidenceRichText';

test('preserves literal HTML in automation errors and attaches the screenshot once', () => {
  const notes = '<p><strong>Resultado obtenido:</strong></p><p>Expected &lt;button&gt; &amp; &quot;Save&quot;</p>';
  const image = 'data:image/png;base64,aGVsbG8=';
  assert.equal(normalizeEvidenceHtml(notes), notes);
  const merged = mergeEvidenceContentWithImage(notes, image);
  assert.ok(merged.startsWith(notes));
  assert.equal((merged.match(/<img /g) || []).length, 1);
  assert.equal(mergeEvidenceContentWithImage(merged, image), merged);
});

test('keeps compatibility with legacy encoded HTML and plain notes', () => {
  assert.equal(normalizeEvidenceHtml('&lt;p&gt;Nota&lt;/p&gt;'), '<p>Nota</p>');
  assert.equal(normalizeEvidenceHtml('Primera línea\nSegunda línea'), '<p>Primera línea</p><p>Segunda línea</p>');
});

test('does not attach an unsafe evidence image and escapes the safe one', () => {
  const notes = '<p>Nota</p>';
  for (const bad of ['x" onerror="alert(1)', 'javascript:alert(1)', 'http://x.test/a.png', 'data:image/svg+xml;base64,aGVsbG8=', 'https://u:p@x.test/a.png']) {
    assert.equal(mergeEvidenceContentWithImage(notes, bad), notes, bad);
    assert.equal(mergeEvidenceContentWithImage('', bad), '', bad);
  }
  const png = 'data:image/png;base64,aGVsbG8=';
  assert.equal(mergeEvidenceContentWithImage(notes, png), `${notes}<p><img src="${png}" alt="Evidencia adjunta" /></p>`);
  const https = 'https://res.cloudinary.com/demo/image/upload/x.png?a=1&b=2';
  assert.equal(
    mergeEvidenceContentWithImage(notes, https),
    `${notes}<p><img src="https://res.cloudinary.com/demo/image/upload/x.png?a=1&amp;b=2" alt="Evidencia adjunta" /></p>`,
  );
});

test('extractFirstSafeImageSrc skips unsafe images and returns the first safe one', () => {
  const png = 'data:image/png;base64,aGVsbG8=';
  assert.equal(extractFirstSafeImageSrc(''), undefined);
  assert.equal(extractFirstSafeImageSrc('<p>sin imagen</p>'), undefined);
  assert.equal(extractFirstSafeImageSrc(`<img src="${png}">`), png);
  assert.equal(extractFirstSafeImageSrc('<img src="x">'), undefined);
  assert.equal(
    extractFirstSafeImageSrc(`<img src="file:///C:/a.png"><img src='https://x.test/b.png' alt="b">`),
    'https://x.test/b.png',
  );
  for (const bad of ['javascript:alert(1)', 'http://x.test/a.png']) {
    assert.equal(extractFirstSafeImageSrc(`<img src="${bad}">`), undefined, bad);
  }
});
