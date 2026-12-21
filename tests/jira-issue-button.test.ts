import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import { build } from 'esbuild';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// El componente arrastra config/http, que lee import.meta.env (inexistente en Node):
// se empaqueta con esbuild definiéndolo vacío y dejando las dependencias externas.
const cacheDir = fileURLToPath(new URL('../node_modules/.cache/qa-jira-issue-button/', import.meta.url));
const outfile = join(cacheDir, 'JiraIssueButton.mjs');
await mkdir(cacheDir, { recursive: true });
await build({
  entryPoints: [fileURLToPath(new URL('../src/modules/jira/components/JiraIssueButton.tsx', import.meta.url))],
  outfile, bundle: true, platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic', logLevel: 'silent',
  define: { 'import.meta.env': '{}' },
});
const { JiraIssueButton } = await import(pathToFileURL(outfile).href);
// El paquete trae su propia copia de src/i18n/i18n (que se inicia vacía sobre el mismo i18next):
// los textos se cargan después de importarlo.
await import('./support/spanishI18n');

const KEY = 'project-a';
const destination = {
  site: 'https://proyecto.atlassian.net', projectId: '1', projectKey: 'QA', projectName: 'QA', issueTypeId: '2', issueTypeName: 'Bug',
};

async function render(
  seed: { data?: Record<string, unknown>; error?: unknown },
  props: { disabled?: boolean } = {},
) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryOnMount: false } } });
  await client.prefetchQuery({
    queryKey: ['jira', KEY],
    queryFn: async () => {
      if (seed.error) throw seed.error;
      return { sendingEnabled: true, destination, ...seed.data };
    },
  });
  return renderToStaticMarkup(
    React.createElement(QueryClientProvider, { client },
      React.createElement(JiraIssueButton, {
        projectKey: KEY, prepare: async () => ({ testRunId: 'r', title: 't' }), onCreated() {}, ...props,
      })),
  );
}

test('sin cuenta conectada guía al miembro y oculta la vista previa', async () => {
  const html = await render({ data: { configured: false, site: null } });
  assert.match(html, /Conecta tu cuenta de Jira/);
  assert.match(html, /<a [^>]*href="\/settings\/integrations"[^>]*>/);
  const link = html.match(/<a [^>]*href="\/settings\/integrations"[^>]*>/)?.[0] ?? '';
  assert.match(link, /target="_blank"/);
  assert.match(link, /rel="noopener noreferrer"/);
  assert.match(html, /Abrir Mis integraciones/);
  assert.match(html, /Ya la conecté/);
  assert.doesNotMatch(html, /Vista previa del reporte/);
});

test('cuenta en otro sitio muestra ambos hosts y oculta la vista previa', async () => {
  const html = await render({ data: { configured: true, site: 'https://otro.atlassian.net/' } });
  assert.match(html, /Tu cuenta de Jira está en otro sitio/);
  assert.match(html, /proyecto\.atlassian\.net/);
  assert.match(html, /otro\.atlassian\.net/);
  assert.doesNotMatch(html, /Vista previa del reporte/);
});

test('conectada en el mismo sitio (con barra final) muestra la vista previa sin avisos', async () => {
  const html = await render({ data: { configured: true, site: 'https://proyecto.atlassian.net/' } });
  assert.match(html, /Vista previa del reporte/);
  assert.doesNotMatch(html, /Conecta tu cuenta de Jira|está en otro sitio|ant-alert/);
});

test('con disabled y sin cuenta muestra el botón deshabilitado y ningún aviso', async () => {
  const html = await render({ data: { configured: false, site: null } }, { disabled: true });
  assert.match(html, /<button[^>]*disabled=""[^>]*>[^]*Vista previa del reporte/);
  assert.doesNotMatch(html, /Conecta tu cuenta de Jira|ant-alert/);
});

test('un 403 muestra el mensaje del backend sin Reintentar', async () => {
  const error = new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
    status: 403, statusText: 'Forbidden', headers: {}, config: {} as never,
    data: { error: { message: 'Tu rol no puede usar Jira.' } },
  });
  const html = await render({ error });
  assert.match(html, /Tu rol no puede usar Jira\./);
  assert.doesNotMatch(html, /Reintentar|ant-alert/);
});

test('otros errores mantienen el aviso con Reintentar', async () => {
  const html = await render({ error: new Error('Fallo de red') });
  assert.match(html, /Fallo de red/);
  assert.match(html, /Reintentar/);
});
