import assert from 'node:assert/strict';
import test from 'node:test';
import {
  APP_NAME_MAX_LENGTH,
  buildEnvBlock,
  buildScriptTag,
} from '../src/modules/observations/components/sourceSnippets';

const origin = 'https://qa.example.com';
const api = 'https://api.example.com';
const key = 'qao_abc123';

test('buildScriptTag usa el nombre del proyecto en data-app', () => {
  const tag = buildScriptTag(origin, api, key, 'Mi Proyecto');
  assert.equal(
    tag,
    '<script async src="https://qa.example.com/observaciones.js" data-api-url="https://api.example.com" data-key="qao_abc123" data-app="Mi Proyecto"></script>',
  );
});

test('buildScriptTag escapa &, comillas y ángulos del nombre', () => {
  const tag = buildScriptTag(origin, api, key, 'A&B "x" <script>');
  assert.ok(tag.includes('data-app="A&amp;B &quot;x&quot; &lt;script&gt;"'));
  assert.equal(tag.match(/data-app="/g)?.length, 1);
});

test('buildScriptTag escapa también origin, api y key', () => {
  const tag = buildScriptTag('https://a.com/?x="1"&y=<2>', 'https://b.com/"', 'k"<>&', 'App');
  assert.ok(tag.includes('src="https://a.com/?x=&quot;1&quot;&amp;y=&lt;2&gt;/observaciones.js"'));
  assert.ok(tag.includes('data-api-url="https://b.com/&quot;"'));
  assert.ok(tag.includes('data-key="k&quot;&lt;&gt;&amp;"'));
});

test('buildScriptTag recorta y colapsa espacios y saltos de línea', () => {
  const tag = buildScriptTag(origin, api, key, '  Mi \n\t  Proyecto\r\n grande  ');
  assert.ok(tag.includes('data-app="Mi Proyecto grande"'));
});

test('buildScriptTag con nombre vacío deja el marcador que se le pase', () => {
  assert.ok(buildScriptTag(origin, api, key, 'Nombre de la aplicación').includes('data-app="Nombre de la aplicación"'));
});

test('buildScriptTag limita el nombre al máximo del widget', () => {
  const tag = buildScriptTag(origin, api, key, 'a'.repeat(APP_NAME_MAX_LENGTH + 50));
  assert.ok(tag.includes(`data-app="${'a'.repeat(APP_NAME_MAX_LENGTH)}"`));
});

test('buildEnvBlock sigue generando las variables VITE_OBSERVACIONES_*', () => {
  const block = buildEnvBlock(origin, api, key);
  assert.ok(block.includes('VITE_OBSERVACIONES_KEY=qao_abc123'));
});
