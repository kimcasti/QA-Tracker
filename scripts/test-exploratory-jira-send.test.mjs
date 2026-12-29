// Offline browser integration for «Enviar a Jira» on exploratory runs: real TestExecutionView, modal, hooks,
// services and PDF builder; every HTTP call is answered inside the browser. No Vite, API, dotenv or Jira.
// Run from client: QA_SECURITY_SCRATCH=<owned scratch> [QA_JIRA_EVIDENCE=<dir>] node scripts/test-exploratory-jira-send.test.mjs
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { i18nLocalesPlugin } from './i18n-esbuild-plugin.mjs';
import ts from 'typescript';
import { chromium, expect } from '@playwright/test';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { compile } from '@tailwindcss/node';
import { Scanner } from '@tailwindcss/oxide';

const scratch = process.env.QA_SECURITY_SCRATCH;
assert.ok(scratch && !resolve(scratch).toLowerCase().startsWith(resolve('.').toLowerCase()), 'Artifacts must stay outside the repository');
const evidence = process.env.QA_JIRA_EVIDENCE || join(scratch, 'evidence');
assert.ok(!resolve(evidence).toLowerCase().startsWith(resolve('.').toLowerCase()), 'Evidence must stay outside the repository');
await mkdir(scratch, { recursive: true });
await mkdir(evidence, { recursive: true });
const ORIGIN = 'https://jira-send.invalid';
const SITE = 'https://empresa.atlassian.net';
const checks = [], errors = [], outbound = [];

const bundle = await build({ stdin: { resolveDir: process.cwd(), loader: 'tsx', contents: `
import React from 'react'; import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {ConfigProvider} from 'antd';
import TestExecutionView from './src/components/TestExecutionView';
import {TestType,ExecutionStatus} from './src/types';
import './src/i18n/i18n';
const run={projectId:'FILTERS',title:'Exploración de altas',description:'',testType:TestType.EXPLORATORY,status:ExecutionStatus.FINAL,executionDate:'2026-03-02',tester:'Ana QA',sprint:'Sprint 7',environment:'QA',buildVersion:'2.4.0',selectedModules:['Alpha'],selectedFunctionalities:['F1','F2'],results:[]};
const note=(id,functionalityId,type,title,createdAt,extra={})=>({id,functionalityId,type,title,contentHtml:'<p>Detalle de '+title+'</p>',createdAt,updatedAt:createdAt,...extra});
window.fixture={cases:[],runs:[
 {...run,id:'run-notebook',exploratoryNotebook:{schemaVersion:1,revision:3,state:'completed',functionalityStates:{},
  conclusionsHtml:'<p>Conclusión general de la exploración.</p><ul><li><p>Repetir la prueba de citas</p></li><li><p>Validar el alta con datos reales</p></li></ul>',
  notes:[note('n1','F1','Correcto','Alta correcta','2026-03-02T09:00:00'),note('n2','F1','Correcto','Edición correcta','2026-03-02T09:10:00'),
   note('n3','F2','Bug','Falla al guardar la cita','2026-03-02T10:00:00',{jiraIssueKey:'LPAS-7',jiraIssueUrl:'https://empresa.atlassian.net/browse/LPAS-7'}),note('n4','F2','Observación','Texto largo en pantalla','2026-03-02T10:30:00')]}},
 {...run,id:'run-uat',title:'UAT de control',testType:TestType.UAT,status:ExecutionStatus.DRAFT}],
 functionalities:[{id:'F1',projectId:'FILTERS',name:'Alta de paciente',module:'Pacientes',status:'En desarrollo'},{id:'F2',projectId:'FILTERS',name:'Agenda',module:'Citas',status:'Completado'}]};
window.reads=[];window.fixtureRole='owner';
const root=createRoot(document.getElementById('root'));let revision=0;
window.mount=(role='owner')=>{window.fixtureRole=role;window.reads=[];const client=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});root.render(<QueryClientProvider key={++revision} client={client}><ConfigProvider theme={{token:{motion:false}}}><TestExecutionView projectId="FILTERS"/></ConfigProvider></QueryClientProvider>);};
` }, bundle: true, write: false, outfile: join(scratch, 'jira-send.js'), platform: 'browser', format: 'iife', loader: { '.webp': 'dataurl' }, jsx: 'automatic', logLevel: 'silent',
  define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: ORIGIN, DEV: false }) },
  plugins: [i18nLocalesPlugin(), { name: 'synthetic-data-boundaries', setup(b) {
    b.onLoad({ filter: /[\\/]hooks[\\/]use(Functionalities|TestCases|TestRunSummaries|TestRuns|Modules|Sprints|Bugs|AutomationImportHistories|ParticipantDirectoryMembers)\.ts$/ }, args => {
      const name = args.path.match(/(use\w+)\.ts$/)[1];
      const data = { useFunctionalities: 'window.fixture.functionalities', useTestCases: 'window.fixture.cases', useTestRunSummaries: 'window.fixture.runs', useModules: 'moduleFixtures', useSprints: 'sprintFixtures' }[name] || 'empty';
      return { loader: 'ts', contents: `const empty=[];const moduleFixtures=[{name:"Alpha"}];const sprintFixtures=[{name:"Sprint 7"}];const save=async v=>v;export function ${name}(){return {data:${data},save,delete:save,saveManyWithSingleRefresh:save}}` };
    });
    b.onLoad({ filter: /[\\/]hooks[\\/]useWorkspaceAccess\.ts$/ }, () => ({ loader: 'ts', resolveDir: process.cwd(), contents: `import {getAccessPermissions} from './src/modules/workspace/utils/accessPermissions';export function useWorkspaceAccess(){const role=window.fixtureRole;return {data:{memberships:[],projects:[]},activeRoleCode:role,...getAccessPermissions(role),projectQuota:{plan:'enterprise',features:{exports:true,ai:false},billing:{planStatus:'active'}}}}` }));
    b.onLoad({ filter: /[\\/]hooks[\\/]useAutomationRunner\.ts$/ }, () => ({ loader: 'ts', contents: `export function useAutomationRunner(){return {inspection:{data:{jobs:[],runners:[],cases:[]}},enqueue:{mutateAsync:async()=>{}}}}` }));
    b.onLoad({ filter: /[\\/]hooks[\\/]usePublicUatSession\.ts$/ }, () => ({ loader: 'ts', contents: `export function usePublicUatManagementAccess(){return false} export function usePublicUatSessionActions(){return {}} export function usePublicUatSessionStatus(){return {}}` }));
    b.onLoad({ filter: /[\\/]services[\\/]testRunsService\.ts$/ }, async args => {
      const source = await readFile(args.path, 'utf8');
      const ast = ts.createSourceFile(args.path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
      const declaration = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === 'getTestRunById');
      assert.ok(declaration?.body);
      const parameter = declaration.parameters[0].name.getText(ast);
      return { loader: 'ts', contents: source.slice(0, declaration.body.getStart(ast)) + `{window.reads.push(${parameter});return structuredClone(window.fixture.runs.find(r=>r.id===${parameter}));}` + source.slice(declaration.body.end) };
    });
  } }] });
const compiler = await compile(await readFile('src/index.css', 'utf8'), { base: resolve('src'), onDependency: () => {} });
const scanner = new Scanner({ sources: [{ base: resolve('src'), pattern: '**/*.{ts,tsx}', negated: false }] });
const css = compiler.build(scanner.scan()) + '\n' + bundle.outputFiles.filter(f => f.path.endsWith('.css')).map(f => f.text).join('\n');
const js = bundle.outputFiles.find(f => f.path.endsWith('.js')).text;

// ---- Simulated server -------------------------------------------------------------------------
let savedNotebook, jiraStatus, quotaError, issueDelays, issueOverrides, previousSends, commentScript, posts, issueGets, exportAuth, exportConsume;
const defaultStatus = () => ({ configured: true, sendingEnabled: true, site: SITE, destination: { site: SITE, projectId: '10000', projectKey: 'LPAS', projectName: 'Plataforma', issueTypeId: '1', issueTypeName: 'Bug' } });
const reset = () => {
  jiraStatus = defaultStatus(); quotaError = false; issueDelays = {}; issueOverrides = {}; previousSends = []; commentScript = []; posts = []; issueGets = []; exportAuth = 0; exportConsume = 0;
};
reset();
const parseMultipart = request => {
  const boundary = /boundary=(.+)$/.exec(request.headers()['content-type'] || '')?.[1];
  assert.ok(boundary, 'multipart content-type with boundary');
  const buffer = request.postDataBuffer();
  const delimiter = Buffer.from(`--${boundary}`);
  const parts = [];
  let position = buffer.indexOf(delimiter);
  while (position >= 0) {
    const next = buffer.indexOf(delimiter, position + delimiter.length);
    if (next < 0) break;
    const chunk = buffer.subarray(position + delimiter.length + 2, next - 2);
    const split = chunk.indexOf('\r\n\r\n');
    const head = chunk.subarray(0, split).toString();
    parts.push({ name: /name="([^"]*)"/.exec(head)?.[1], filename: /filename="([^"]*)"/.exec(head)?.[1], body: chunk.subarray(split + 4) });
    position = next;
  }
  // Browsers serialise newlines in form fields as CRLF; the server must normalise them before measuring or formatting.
  const fields = Object.fromEntries(parts.filter(part => part.filename === undefined).map(part => [part.name, part.body.toString('utf8').replace(/\r\n/g, '\n')]));
  const files = parts.filter(part => part.filename !== undefined);
  return { fields, files, urlPath: new URL(request.url()).pathname };
};
const errorBody = (status, code, message, details = {}) => ({ status, json: { error: { status, name: 'ApplicationError', message, details: { code, ...details } } } });
const issueFor = key => ({ key, summary: 'La agenda no guarda la cita nueva', status: 'En curso', projectKey: 'LPAS', projectName: 'Plataforma', url: `${SITE}/browse/${key}`, previousSends, ...(issueOverrides[key] || {}) });

const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const page = await browser.newPage({ locale: 'es-CO',  viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  page.on('console', m => { if (m.type()==='error') console.error('console:', m.text().slice(0,300)); });
  page.on('pageerror', error => { errors.push(error.message); console.error('Browser error:', error.message); });
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), method = request.method();
    if (request.isNavigationRequest() && request.url() === `${ORIGIN}/`) return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div>' });
    if (url.origin === ORIGIN) {
      const reply = (status, json) => route.fulfill({ status, json });
      if (url.pathname === '/api/me/project-contexts') return reply(200, { projects: [{ documentId: 'proj-doc', key: 'FILTERS' }] });
      if (url.pathname === '/api/plan-access/export' && method === 'POST') {
        if (quotaError) return reply(403, { error: { message: 'Has alcanzado el límite de exportaciones de tu plan' } });
        exportAuth += 1; return reply(200, { data: { allowed: true, plan: 'enterprise', feature: 'exports' } });
      }
      if (url.pathname === '/api/plan-access/export/consume' && method === 'POST') { exportConsume += 1; return reply(200, { data: { usedThisMonth: exportConsume, resetAt: null } }); }
      if (url.pathname === '/api/test-runs/run-active/exploration' && method === 'PUT') {
        const { notebook, expectedRevision } = request.postDataJSON().data;
        savedNotebook = { ...notebook, revision: expectedRevision + 1 };
        return reply(200, { data: savedNotebook });
      }
      if (url.pathname === '/api/test-runs/run-active' && method === 'GET') return reply(200, { data: { documentId: 'run-active', exploratoryNotebook: savedNotebook } });
      if (url.pathname === '/api/pricing' && method === 'GET') return reply(200, { data: { growth: { priceMonthlyUsd: 6, exchangeRate: 4150, exchangeRateDate: '2026-12-01' } } });
      if (url.pathname === '/api/jira-integration/FILTERS' && method === 'GET') return reply(200, { data: jiraStatus });
      const issue = /^\/api\/jira-integration\/FILTERS\/issues\/([A-Z0-9-]+)$/.exec(url.pathname);
      if (issue && method === 'GET') {
        issueGets.push({ key: issue[1], testRunId: url.searchParams.get('testRunId') });
        if (issueDelays[issue[1]]) await issueDelays[issue[1]];
        const override = issueOverrides[issue[1]];
        if (override?.error) return reply(override.error.status, { error: { status: override.error.status, message: override.error.message } });
        return reply(200, { data: issueFor(override?.returnKey || issue[1]) });
      }
      const comment = /^\/api\/jira-integration\/FILTERS\/issues\/([A-Z0-9-]+)\/comments$/.exec(url.pathname);
      if (comment && method === 'POST') {
        const parsed = parseMultipart(request);
        posts.push({ key: comment[1], ...parsed });
        const step = commentScript.shift();
        if (step?.hold) await step.hold;
        if (step?.abort) return route.abort('connectionfailed');
        if (step?.error) return route.fulfill({ status: step.error.status, json: step.error.json });
        return reply(200, { data: { key: comment[1], url: `${SITE}/browse/${comment[1]}`, commentId: '10001', attachment: parsed.files.length > 0, warning: step?.warning ?? null } });
      }
    }
    outbound.push(`${method} ${request.url()}`); return route.abort();
  });
  await page.goto(`${ORIGIN}/`);
  await page.addStyleTag({ content: css }); await page.addScriptTag({ content: js });

  const dialog = page.getByRole('dialog', { name: 'Enviar a Jira' });
  const ticketField = page.getByLabel('Clave del ticket', { exact: true });
  const searchButton = page.getByRole('button', { name: 'Buscar ticket', exact: true });
  const commentField = page.getByLabel('Comentario', { exact: true });
  const pdfBox = page.getByLabel('Adjuntar el PDF de la exploración', { exact: true });
  const sendButton = key => dialog.getByRole('button', { name: `Enviar a ${key}`, exact: true });
  const notebookRow = () => page.locator('tr[data-row-key="run-notebook"]');
  const fresh = async (role = 'owner') => { reset(); await page.setViewportSize({ width: 1280, height: 900 }); await page.evaluate(r => window.mount(r), role); await expect(notebookRow()).toBeVisible(); };
  const openFromHeader = async () => {
    await notebookRow().getByRole('button', { name: /Continuar|Iniciar|Ver/ }).first().click();
    await expect(page.getByRole('button', { name: /Nueva nota/ })).toBeVisible();
    await page.getByRole('button', { name: 'Enviar a Jira', exact: true }).click();
    await expect(dialog).toBeVisible();
  };
  const find = async (value, key = value) => { await ticketField.fill(value); await ticketField.press('Enter'); await expect(dialog.getByRole('region', { name: 'Ticket encontrado' })).toContainText(key); };
  const shoot = async name => {
    for (const [label, width, height] of [['1280', 1280, 900], ['375', 375, 1150]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(150);
      await page.screenshot({ path: join(evidence, `${name}-${label}.png`), fullPage: false, animations: 'disabled' });
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  };
  const noHorizontalScroll = async width => {
    await page.setViewportSize({ width, height: 800 });
    const overflow = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth - document.documentElement.clientWidth, modal: (() => { const wrap = document.querySelector('.ant-modal-wrap'); return wrap ? wrap.scrollWidth - wrap.clientWidth : 0; })() }));
    assert.ok(overflow.doc <= 0 && overflow.modal <= 0, `Horizontal scroll at ${width}px: ${JSON.stringify(overflow)}`);
  };
  const lastPost = () => posts[posts.length - 1];

  // 1. Permissions and entry points -------------------------------------------------------------
  await fresh('owner');
  await expect(page.locator('tr[data-row-key="run-uat"]').getByRole('button', { name: 'Enviar a Jira' })).toHaveCount(0);
  await notebookRow().getByRole('button', { name: 'Más acciones', exact: true }).click();
  await expect(page.getByRole('menuitem', { name: 'Enviar a Jira' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Descargar PDF' })).toBeVisible();
  await page.getByRole('menuitem', { name: 'Enviar a Jira' }).click();
  await expect(dialog).toBeVisible();
  checks.push('owner: «Enviar a Jira» in the history menu (next to Descargar PDF and Eliminar); not offered for UAT runs');
  await fresh('qa-engineer');
  await notebookRow().getByRole('button', { name: 'Descargar PDF', exact: true }).waitFor();
  await notebookRow().getByRole('button', { name: 'Enviar a Jira', exact: true }).click();
  await expect(dialog).toBeVisible();
  checks.push('qa-engineer: PDF and Jira stay as direct buttons in the history row; the Jira button opens the modal');
  for (const role of ['manager', 'viewer']) {
    await fresh(role);
    await expect(notebookRow().getByRole('button', { name: 'Enviar a Jira', exact: true })).toHaveCount(0);
    await expect(notebookRow().getByRole('menuitem', { name: 'Enviar a Jira' })).toHaveCount(0);
    if (role === 'manager') {
      await notebookRow().getByRole('button', { name: /Continuar|Iniciar|Ver/ }).first().click();
      await expect(page.getByRole('button', { name: /Nueva nota/ })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Descargar PDF' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Enviar a Jira', exact: true })).toHaveCount(0);
    }
  }
  checks.push('manager and viewer: no «Enviar a Jira» in row, menu or notebook header');

  // 2. Form, search, found ticket, defaults ------------------------------------------------------
  await fresh();
  await openFromHeader();
  await expect(ticketField).toHaveValue('LPAS-');
  await expect(ticketField).toHaveAttribute('placeholder', 'LPAS-123');
  await expect(sendButton('Jira')).toBeDisabled();
  await expect(dialog.getByText('Lo verán todas las personas con acceso a ese ticket, incluidas las capturas del PDF.')).toHaveCount(0);
  await shoot('01-formulario');
  await find(`${SITE}/browse/LPAS-12?focusedCommentId=5`, 'LPAS-12');
  assert.deepEqual(issueGets, [{ key: 'LPAS-12', testRunId: 'run-notebook' }]);
  await expect(ticketField).toHaveValue('LPAS-12');
  await expect(dialog.getByText('La agenda no guarda la cita nueva')).toBeVisible();
  await expect(dialog.getByText('En curso')).toBeVisible();
  await expect(dialog.getByText('LPAS · Plataforma')).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'LPAS-12' })).toHaveAttribute('href', `${SITE}/browse/LPAS-12`);
  await expect(commentField).toBeVisible();
  await expect(pdfBox).toBeChecked();
  const defaultComment = await commentField.inputValue();
  assert.equal(defaultComment, [
    'Exploración: Exploración de altas', 'Tester: Ana QA · Ambiente: QA · Sprint: Sprint 7 · Estado: Finalizada', '4 notas: 2 correctas, 1 observación, 1 bug', '',
    'Bugs:', '- Falla al guardar la cita (Citas / Agenda) https://empresa.atlassian.net/browse/LPAS-7', '',
    'Conclusiones:', 'Conclusión general de la exploración.', '', '- Repetir la prueba de citas', '- Validar el alta con datos reales', '', 'PDF completo en los adjuntos del ticket.',
  ].join('\n'));
  await expect(dialog.getByText(`${defaultComment.length}/16000`)).toBeVisible();
  await expect(dialog.getByText('Lo verán todas las personas con acceso a ese ticket, incluidas las capturas del PDF.')).toBeVisible();
  await pdfBox.uncheck();
  assert.ok(!(await commentField.inputValue()).includes('PDF completo en los adjuntos'));
  await commentField.fill(`${(await commentField.inputValue())}\n\nMi nota propia`);
  await pdfBox.check();
  assert.equal(await commentField.inputValue(), `${defaultComment.replace(/\n\nPDF completo en los adjuntos del ticket\.$/, '')}\n\nMi nota propia\n\nPDF completo en los adjuntos del ticket.`);
  await commentField.fill(defaultComment);
  await shoot('02-ticket-encontrado');
  checks.push('Form prefilled with the destination key; URL pasted → key extracted; found ticket shows key, title, status, project, link; default comment exact; PDF line toggles without losing edits');

  // 3. Full send: real PDF in multipart, one export ---------------------------------------------
  await sendButton('LPAS-12').click();
  await expect(dialog.getByText('Comentario enviado a Jira.')).toBeVisible();
  assert.equal(posts.length, 1);
  const first = posts[0];
  assert.equal(first.urlPath, '/api/jira-integration/FILTERS/issues/LPAS-12/comments');
  assert.equal(first.fields.testRunId, 'run-notebook');
  assert.match(first.fields.sendId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(first.fields.comment, defaultComment);
  assert.equal(first.files.length, 1);
  assert.equal(first.files[0].name, 'files');
  assert.match(first.files[0].filename, /^Exploración de altas_\d{8}\.pdf$/);
  assert.equal(first.files[0].body.subarray(0, 5).toString('latin1'), '%PDF-');
  assert.ok(first.files[0].body.toString('latin1').includes('Reporte de exploraci'));
  assert.ok(first.files[0].body.length > 1000);
  assert.deepEqual([exportAuth, exportConsume], [1, 1], 'One export authorised and consumed');
  await expect(dialog.getByRole('link', { name: 'Abrir LPAS-12 en Jira' })).toHaveAttribute('href', `${SITE}/browse/LPAS-12`);
  await expect(dialog.getByRole('button', { name: /^Enviar a/ })).toHaveCount(0);
  await shoot('05-exito');
  await noHorizontalScroll(320);
  checks.push('Full flow: multipart carries testRunId, sendId (UUID), comment and a real PDF (%PDF-) in «files»; counts as exactly one export; success shows the ticket link');
  // Reopen from zero.
  await dialog.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: 'Enviar a Jira', exact: true }).click();
  await expect(ticketField).toHaveValue('LPAS-');
  await expect(commentField).toHaveCount(0);
  await expect(dialog.getByText('Comentario enviado a Jira.')).toHaveCount(0);
  checks.push('Closing and reopening starts from zero');

  // 4. Previous sends warning --------------------------------------------------------------------
  await fresh(); previousSends = [{ sentAt: '2026-03-04T09:00:00', attachment: true }, { sentAt: '2026-03-05T14:30:00', attachment: false }];
  await openFromHeader(); await find('lpas-13', 'LPAS-13');
  await expect(dialog.getByText('Ya enviaste esta exploración a este ticket el 05/03/2026 14:30.')).toBeVisible();
  await expect(sendButton('LPAS-13')).toBeEnabled();
  await shoot('03-envio-previo');
  checks.push('Previous sends: warning with the latest date, does not block');

  // 5. Rejected, retry with the same PDF and the same sendId even after editing --------------------
  await fresh(); await openFromHeader(); await find('LPAS-14');
  commentScript = [{ error: errorBody(502, 'JIRA_SEND_REJECTED', 'La cuenta no tiene permisos para esta operación en Jira. El PDF ya está en el ticket; al reintentar solo se publicará el comentario.', { attachment: true }) }];
  await sendButton('LPAS-14').click();
  const failedAlert = dialog.getByRole('alert').filter({ hasText: 'La cuenta no tiene permisos para esta operación en Jira. El PDF ya está en el ticket; al reintentar solo se publicará el comentario.' });
  await expect(failedAlert).toBeVisible();
  await expect(failedAlert).toContainText('al reintentar solo se publicará el comentario');
  await expect(failedAlert).not.toContainText('Puedes corregir');
  await expect(commentField).toBeEnabled();
  await shoot('04-error');
  const firstId = posts[0].fields.sendId, firstPdf = posts[0].files[0].body;
  const readsAfterFirstAttempt = (await page.evaluate(() => window.reads)).length;
  await commentField.fill(`${await commentField.inputValue()}\nTexto corregido`);
  await sendButton('LPAS-14').click();
  await expect(dialog.getByText('Comentario enviado a Jira.')).toBeVisible();
  assert.equal(posts.length, 2);
  assert.equal(posts[1].fields.sendId, firstId, 'sendId kept after editing the comment');
  assert.ok(posts[1].fields.comment.includes('Texto corregido'));
  assert.ok(posts[1].files[0].body.equals(firstPdf), 'The saved PDF is reused');
  assert.deepEqual([exportAuth, exportConsume], [1, 1], 'Retry does not regenerate nor consume another export');
  assert.equal((await page.evaluate(() => window.reads)).length, readsAfterFirstAttempt, 'The retry does not read the run again');
  checks.push('Rejected: message shown as received; retry (even with edited comment) keeps the sendId, reuses the PDF and does not consume another export');

  // 6. Unchecking the PDF after an error keeps the sendId; a different ticket renews it ---------------
  await fresh(); await openFromHeader(); await find('LPAS-15');
  commentScript = [{ error: errorBody(400, 'JIRA_SEND_REJECTED', 'Jira rechazó los campos del reporte. Revisa los requisitos del proyecto. Puedes reintentar el envío.') }];
  await sendButton('LPAS-15').click();
  await expect(dialog.getByText('Jira rechazó los campos del reporte. Revisa los requisitos del proyecto. Puedes reintentar el envío.')).toBeVisible();
  await pdfBox.uncheck();
  await sendButton('LPAS-15').click();
  await expect(dialog.getByText('Comentario enviado a Jira.')).toBeVisible();
  assert.equal(posts[1].fields.sendId, posts[0].fields.sendId);
  assert.equal(posts[1].files.length, 0);
  await fresh(); await openFromHeader(); await find('LPAS-15');
  commentScript = [{ error: errorBody(400, 'JIRA_SEND_REJECTED', 'Jira rechazó los campos del reporte. Revisa los requisitos del proyecto. Puedes reintentar el envío.') }];
  await sendButton('LPAS-15').click();
  await expect(dialog.getByText('Jira rechazó los campos del reporte. Revisa los requisitos del proyecto. Puedes reintentar el envío.')).toBeVisible();
  await find('LPAS-16');
  await sendButton('LPAS-16').click();
  await expect(dialog.getByText('Comentario enviado a Jira.')).toBeVisible();
  assert.notEqual(posts[1].fields.sendId, posts[0].fields.sendId, 'Another ticket gets another sendId');
  checks.push('sendId is kept when the PDF box changes and renewed when the ticket changes');

  // 7. Network failure: locked, «Comprobar envío» repeats the same request ---------------------------
  await fresh(); await openFromHeader(); await find('LPAS-17');
  commentScript = [{ abort: true }];
  await sendButton('LPAS-17').click();
  await expect(dialog.getByText('No sabemos si el comentario llegó a Jira.')).toBeVisible();
  await expect(commentField).toBeDisabled();
  await expect(pdfBox).toBeDisabled();
  await expect(ticketField).toBeDisabled();
  await expect(dialog.getByRole('link', { name: 'LPAS-17' }).nth(1)).toHaveCount(0);
  commentScript = [{ error: errorBody(409, 'JIRA_SEND_IN_PROGRESS', 'Este envío está en curso.') }];
  await page.getByRole('button', { name: 'Comprobar envío', exact: true }).click();
  await expect(dialog.getByText('Este envío está en curso.')).toBeVisible();
  await page.getByRole('button', { name: 'Comprobar envío', exact: true }).click();
  await expect(dialog.getByText('Comentario enviado a Jira.')).toBeVisible();
  assert.equal(posts.length, 3);
  assert.equal(new Set(posts.map(post => post.fields.sendId)).size, 1);
  assert.equal(new Set(posts.map(post => post.fields.comment)).size, 1);
  assert.ok(posts.every(post => post.files.length === 1 && post.files[0].body.equals(posts[0].files[0].body)));
  assert.deepEqual([exportAuth, exportConsume], [1, 1]);
  checks.push('Network failure / in progress: comment, PDF box and ticket locked; «Comprobar envío» repeats the identical request (same sendId, content, PDF) until it resolves');

  // 8. Uncertain: link + review checkbox, then a new sendId -----------------------------------------
  await fresh(); await openFromHeader(); await find('LPAS-18');
  commentScript = [{ error: errorBody(409, 'JIRA_SEND_UNCERTAIN', 'No se pudo confirmar este envío en Jira. Revisa el ticket en Jira antes de volver a enviarlo; está bloqueado para evitar duplicados.') }];
  await sendButton('LPAS-18').click();
  await expect(dialog.getByText('No se pudo confirmar este envío en Jira. Revisa el ticket en Jira antes de volver a enviarlo; está bloqueado para evitar duplicados.')).toBeVisible();
  await expect(dialog.getByRole('alert').getByRole('link', { name: 'Abrir LPAS-18 en Jira' })).toHaveAttribute('href', `${SITE}/browse/LPAS-18`);
  await expect(sendButton('LPAS-18')).toBeDisabled();
  await expect(commentField).toBeDisabled();
  await dialog.getByRole('checkbox', { name: 'Ya revisé el ticket y no se envió' }).check();
  await expect(sendButton('LPAS-18')).toBeEnabled();
  await expect(commentField).toBeEnabled();
  await commentField.fill(`${await commentField.inputValue()}\nAjuste`);
  await sendButton('LPAS-18').click();
  await expect(dialog.getByText('Comentario enviado a Jira.')).toBeVisible();
  assert.notEqual(posts[1].fields.sendId, posts[0].fields.sendId, 'New sendId after confirming the review');
  checks.push('Uncertain: ticket link and «Ya revisé…» required; sending is blocked until ticked, then a new sendId is used');

  // 9. Quota exhausted / generation failure: reason shown, nothing sent, explicit «sin PDF» ------------
  await fresh(); quotaError = true; await openFromHeader(); await find('LPAS-19');
  await sendButton('LPAS-19').click();
  const quota = dialog.getByRole('alert').filter({ hasText: 'Has alcanzado el límite de exportaciones de tu plan' });
  await expect(quota).toBeVisible();
  assert.equal(posts.length, 0, 'Nothing is sent without the PDF unless the person decides it');
  await quota.getByRole('button', { name: 'Enviar sin PDF', exact: true }).click();
  await expect(pdfBox).not.toBeChecked();
  assert.ok(!(await commentField.inputValue()).includes('PDF completo en los adjuntos'));
  assert.equal(posts.length, 0, '«Enviar sin PDF» only unchecks the box');
  await sendButton('LPAS-19').click();
  await expect(dialog.getByText('Comentario enviado a Jira.')).toBeVisible();
  assert.equal(posts.length, 1); assert.equal(posts[0].files.length, 0);
  checks.push('Quota exhausted: reason shown, no send; «Enviar sin PDF» is an explicit step and the POST carries no file');

  // 10. PDF over 25 MB ------------------------------------------------------------------------------------
  await fresh(); await openFromHeader(); await find('LPAS-20');
  await page.evaluate(() => { window.__size = Object.getOwnPropertyDescriptor(Blob.prototype, 'size'); Object.defineProperty(Blob.prototype, 'size', { configurable: true, get: () => 30 * 1024 * 1024 }); });
  await sendButton('LPAS-20').click();
  await expect(dialog.getByText(/El PDF pesa 30,0 MB y el máximo para enviarlo es 25 MB\./)).toBeVisible();
  await page.evaluate(() => Object.defineProperty(Blob.prototype, 'size', window.__size));
  assert.equal(posts.length, 0);
  await dialog.getByRole('button', { name: 'Enviar sin PDF', exact: true }).click();
  await sendButton('LPAS-20').click();
  await expect(dialog.getByText('Comentario enviado a Jira.')).toBeVisible();
  assert.equal(posts[0].files.length, 0);
  checks.push('PDF over 25 MB: explained, not sent, offer to send without PDF');

  // 11. Double click and no closing while sending ---------------------------------------------------------------
  await fresh(); await openFromHeader(); await find('LPAS-21');
  let release; commentScript = [{ hold: new Promise(resolve => { release = resolve; }) }];
  await sendButton('LPAS-21').dblclick();
  await expect(dialog.getByText('Enviando a Jira…')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Cancelar', exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  assert.equal(posts.length, 1, 'Double click sends once');
  release();
  await expect(dialog.getByText('Comentario enviado a Jira.')).toBeVisible();
  assert.equal(posts.length, 1);
  checks.push('Double click sends once; while sending the modal cannot be closed and phases are announced');

  // 12. Search rules: other site, stale answers, moved ticket, errors -----------------------------------------------
  await fresh(); await openFromHeader();
  await ticketField.fill('https://otra.atlassian.net/browse/LPAS-1'); await ticketField.press('Enter');
  await expect(dialog.getByRole('alert').filter({ hasText: 'otra.atlassian.net' })).toBeVisible();
  assert.equal(issueGets.length, 0);
  await ticketField.fill('hola'); await searchButton.click();
  await expect(dialog.getByText('Escribe la clave del ticket, como LPAS-123, o pega su enlace.')).toBeVisible();
  await ticketField.fill(`${SITE}/jira/software/projects/LPAS/boards/2?selectedIssue=LPAS-31`); await searchButton.click();
  await expect(dialog.getByRole('region', { name: 'Ticket encontrado' })).toContainText('LPAS-31');
  let releaseSlow; issueDelays['LPAS-40'] = new Promise(resolve => { releaseSlow = resolve; });
  await ticketField.fill('LPAS-40'); await searchButton.click();
  await expect(dialog.getByText('Buscando ticket…')).toBeVisible();
  await expect(dialog.getByRole('region', { name: 'Ticket encontrado' })).toHaveCount(0);
  await ticketField.fill('LPAS-41'); await searchButton.click();
  await expect(dialog.getByRole('region', { name: 'Ticket encontrado' })).toContainText('LPAS-41');
  releaseSlow(); await page.waitForTimeout(300);
  await expect(dialog.getByRole('region', { name: 'Ticket encontrado' })).toContainText('LPAS-41');
  await expect(dialog.getByRole('region', { name: 'Ticket encontrado' })).not.toContainText('LPAS-40');
  await ticketField.fill('LPAS-42');
  await expect(dialog.getByRole('region', { name: 'Ticket encontrado' })).toHaveCount(0);
  await expect(commentField).toHaveCount(0);
  issueOverrides['LPAS-43'] = { error: { status: 404, message: 'No encontramos ese ticket en Jira.' } };
  await ticketField.fill('LPAS-43'); await searchButton.click();
  await expect(dialog.getByText('No encontramos ese ticket en Jira.')).toBeVisible();
  issueOverrides['LPAS-44'] = { returnKey: 'NEW-9' };
  await ticketField.fill('LPAS-44'); await searchButton.click();
  await expect(dialog.getByRole('region', { name: 'Ticket encontrado' })).toContainText('NEW-9');
  await sendButton('NEW-9').click();
  await expect(dialog.getByText('Comentario enviado a Jira.')).toBeVisible();
  assert.equal(lastPost().key, 'NEW-9');
  checks.push('Search: other-site URL rejected without request; selectedIssue URL accepted; stale answer ignored; editing the key invalidates the result; API error shown; moved ticket uses the returned key');

  // 13. Connection states ---------------------------------------------------------------------------------------------
  await fresh(); jiraStatus = { ...defaultStatus(), configured: false, site: null }; await openFromHeader();
  await expect(dialog.getByText('Conecta tu cuenta de Jira')).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Abrir Mis integraciones' })).toHaveAttribute('href', '/settings/integrations');
  await expect(ticketField).toHaveCount(0);
  await fresh(); jiraStatus = { ...defaultStatus(), site: 'https://otro.atlassian.net' }; await openFromHeader();
  await expect(dialog.getByText('Tu cuenta de Jira está en otro sitio')).toBeVisible();
  await expect(dialog.getByText('Este proyecto envía los reportes a empresa.atlassian.net y tu cuenta está conectada a otro.atlassian.net.', { exact: false })).toBeVisible();
  await fresh(); jiraStatus = { ...defaultStatus(), destination: null }; await openFromHeader();
  await expect(dialog.getByText('Configura el destino de Jira en Configuración, pestaña Integraciones.')).toBeVisible();
  await expect(ticketField).toHaveCount(0);
  await fresh(); jiraStatus = { ...defaultStatus(), sendingEnabled: false }; await openFromHeader(); await find('LPAS-22');
  await expect(dialog.getByText('Solo vista previa: envío deshabilitado')).toBeVisible();
  await expect(sendButton('LPAS-22')).toBeDisabled();
  checks.push('Connection states: no account, other site, no destination, sending disabled (same texts and links as the issue button)');

  // 14. Unsaved drafts notice, comment rules -------------------------------------------------------------------------------
  await page.evaluate(() => { const base = window.fixture.runs[0]; window.fixture.runs.push({ ...base, id: 'run-active', title: 'Exploración en curso', status: 'Borrador', exploratoryNotebook: { ...base.exploratoryNotebook, state: 'active' } }); });
  await fresh();
  await page.locator('tr[data-row-key="run-active"]').getByRole('button', { name: /Continuar|Iniciar|Ver/ }).first().click();
  await expect(page.getByRole('button', { name: /Nueva nota/ })).toBeVisible();
  await page.getByRole('textbox', { name: 'Contenido de la nota', exact: true }).fill('Borrador sin guardar');
  await page.getByRole('button', { name: 'Enviar a Jira', exact: true }).click();
  await expect(dialog.getByText('Los borradores sin guardar no se incluyen en el comentario ni en el PDF.')).toBeVisible();
  await find('LPAS-23');
  await commentField.fill('   ');
  await expect(sendButton('LPAS-23')).toBeDisabled();
  await commentField.fill('x'.repeat(16001));
  await expect(dialog.getByText('16001/16000')).toBeVisible();
  await expect(sendButton('LPAS-23')).toBeDisabled();
  await commentField.fill('x'.repeat(16000));
  await expect(sendButton('LPAS-23')).toBeEnabled();
  checks.push('Drafts notice; empty or over-limit comment disables sending');

  // 15. Responsive and accessibility ------------------------------------------------------------------------------------------
  await fresh(); await openFromHeader(); await find('LPAS-24');
  for (const width of [320, 375]) {
    await noHorizontalScroll(width);
    for (const locator of [ticketField, searchButton, sendButton('LPAS-24'), dialog.getByRole('button', { name: 'Cancelar', exact: true })]) {
      const box = await locator.boundingBox();
      assert.ok(box.height >= 43.5, `Touch target ${box.height}px at ${width}px`);
    }
    const checkbox = await dialog.locator('label.ant-checkbox-wrapper').first().boundingBox();
    assert.ok(checkbox.height >= 43.5, `Checkbox row ${checkbox.height}px`);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(dialog.locator('[aria-live="polite"]').first()).toBeAttached();
  await expect(dialog.locator('#jira-send-ticket-error[role="alert"]')).toBeAttached();
  await ticketField.focus(); await page.keyboard.press('Tab');
  await expect(searchButton).toBeFocused();
  checks.push('320 and 375 px: no horizontal scroll, controls at least 44 px tall; live regions present; keyboard order ticket field → search');

  // 16. Offer after saving a reference: ticket prefilled and searched once, never sent ------------------------
  await fresh();
  await page.locator('tr[data-row-key="run-active"]').getByRole('button', { name: /Continuar|Iniciar|Ver/ }).first().click();
  await page.getByLabel('Tipo de nota', { exact: true }).selectOption('Bug');
  await page.getByLabel('Título opcional', { exact: true }).fill('Bug ya reportado');
  await page.getByRole('button', { name: 'Vincular referencia existente', exact: true }).click();
  await ticketField.fill('LPAS-55');
  await page.getByRole('button', { name: 'Guardar nota', exact: true }).click();
  await page.getByRole('button', { name: 'Preparar envío a LPAS-55', exact: true }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(':focus')).toHaveCount(1);
  await expect(ticketField).toHaveValue('LPAS-55');
  await expect(dialog.getByRole('region', { name: 'Ticket encontrado' })).toContainText('LPAS-55');
  await expect(sendButton('LPAS-55')).toBeEnabled();
  await page.waitForTimeout(500);
  assert.deepEqual(issueGets, [{ key: 'LPAS-55', testRunId: 'run-active' }], 'Exactly one automatic search');
  assert.equal(posts.length, 0, 'Nothing is sent without the click');
  await find('LPAS-56');
  assert.deepEqual(issueGets.map(item => item.key), ['LPAS-55', 'LPAS-56']);
  await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByLabel('Título opcional', { exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Enviar a Jira', exact: true }).click();
  await expect(ticketField).toHaveValue('LPAS-');
  await expect(dialog.getByRole('region', { name: 'Ticket encontrado' })).toHaveCount(0);
  assert.equal(issueGets.length, 2, 'Opening from the header does not search');
  assert.equal(posts.length, 0);
  checks.push('Offer after saving a reference: modal opens with the ticket, one automatic search, no send; reopening starts without ticket');

  assert.deepEqual(outbound, []);
  assert.deepEqual(errors, []);
  await writeFile(join(scratch, 'exploratory-jira-send-results.json'), JSON.stringify({ passed: true, checks, errors, outbound }, null, 2));
  console.log(JSON.stringify({ passed: true, checks, errors, outbound }, null, 2));
} finally { await browser.close(); }
