// Offline real component + query hook + deletion transport. No listener, dotenv or database.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium, expect } from '@playwright/test';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
const scratch = process.env.QA_SECURITY_SCRATCH;
assert.ok(scratch && !resolve(scratch).toLowerCase().startsWith(resolve('.').toLowerCase()), 'Select scratch outside the repository');
await mkdir(scratch, { recursive: true });
const phase = 'guard';
const results = [];
const bundle = await build({ stdin: { resolveDir: process.cwd(), loader: 'tsx', contents: `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ConfigProvider } from 'antd';
import FunctionalityList from './src/components/FunctionalityList';
import i18n from './src/i18n/i18n';
import { setStoredToken } from './src/config/http';
setStoredToken('synthetic-offline-token');
const root = createRoot(document.getElementById('root'));
let revision = 0;
window.mount = async (viewer = false, language = 'es') => {
  window.fixtureViewer = viewer;
  await i18n.changeLanguage(language);
  const client = new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});
  root.render(<QueryClientProvider key={++revision} client={client}><ConfigProvider theme={{token:{motion:false}}}><FunctionalityList projectId="SYNTHETIC" /></ConfigProvider></QueryClientProvider>);
};` }, bundle: true, write: false, platform: 'browser', format: 'iife', jsx: 'automatic', logLevel: 'silent',
  alias: { '@rc-component/motion': resolve('node_modules/@rc-component/motion/es/index.js') },
  define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: 'https://bulk-delete.invalid', VITE_USE_SERVICE_AUTH: 'false', DEV: false }) },
  plugins: [{ name: 'synthetic-nonfunctional-context', setup(b) {
    b.onLoad({ filter: /useFunctionalities\.ts$/ }, async args => ({
      contents: (await readFile(args.path, 'utf8')).replace('    ...query,',
        `    ...query, refetch: (...args) => { if (window.throwReconciliation) throw Error('Synthetic reconciliation exception'); return query.refetch(...args); },`),
      loader: 'ts',
    }));
    b.onLoad({ filter: /[\\/]hooks[\\/]use(Modules|Roles|Sprints|DeliveryUnits)\.ts$/ }, args => {
      const name = args.path.match(/use(\w+)\.ts$/)[1];
      return { contents: `export function use${name}(){return {data:[]}}`, loader: 'ts' };
    });
    b.onLoad({ filter: /[\\/]hooks[\\/]useWorkspaceAccess\.ts$/ }, () => ({ contents: 'export function useWorkspaceAccess(){return {isViewer:window.fixtureViewer}}', loader: 'ts' }));
  } }],
});
const js = bundle.outputFiles.find(file => file.path.endsWith('.js'))?.text || bundle.outputFiles[0].text;
const { compile } = await import('@tailwindcss/node');
const { Scanner } = await import('@tailwindcss/oxide');
const compiler = await compile(await readFile('src/index.css', 'utf8'), {base:resolve('src'),onDependency:()=>{}});
const scanner = new Scanner({sources:[{base:resolve('src'),pattern:'**/*.{ts,tsx}',negated:false}]});
const css = compiler.build(scanner.scan());
const browser = await chromium.launch({ channel: 'msedge', headless: true });
let rows;
let writes = [];
let reads = [];
let failId;
let counts = {};
let countFailure = false;
let raceId;
let countReads = [];
let viewedCases = [];
let hold;
let release;
const unexpected = [];
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 }, reducedMotion: 'reduce' });
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    if (req.isNavigationRequest() && req.url() === 'https://bulk-delete.invalid/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div>' });
    const reply = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.origin === 'https://bulk-delete.invalid' && url.pathname === '/api/functionalities' && req.method() === 'GET') {
      assert.equal(url.searchParams.get('filters[project][key][$eq]'), 'SYNTHETIC');
      const code = url.searchParams.get('filters[code][$eq]'); reads.push(code);
      return reply({ data: code ? rows.filter(row => row.code === code) : rows });
    }
    if (url.origin === 'https://bulk-delete.invalid' && url.pathname === '/api/me/project-contexts') {
      return reply({projects:[{key:'SYNTHETIC',documentId:'projectSynthetic',organization:{documentId:'orgSynthetic'}}]});
    }
    if (url.origin === 'https://bulk-delete.invalid' && ['/api/test-case-templates','/api/project-modules'].includes(url.pathname)) return reply({data:[]});
    if (url.origin === 'https://bulk-delete.invalid' && url.pathname === '/api/test-cases' && req.method() === 'GET') {
      assert.equal(req.headers().authorization, 'Bearer synthetic-offline-token', 'count/view uses actual authenticated transport');
      const id = url.searchParams.get('filters[functionality][documentId][$eq]');
      assert.ok(['persist1','persist2','persist3'].includes(id), 'exact canonical functionality filter');
      if (url.searchParams.has('filters[project][key][$eq]')) {
        assert.equal(url.searchParams.get('filters[project][key][$eq]'), 'SYNTHETIC');
        countReads.push(id);
        if (countFailure) return reply({error:{message:'Synthetic denied count'}},403);
        return reply({data:[],meta:{pagination:{total:counts[id] ?? 0}}});
      }
      assert.equal(url.searchParams.get('filters[project][documentId][$eq]'), 'projectSynthetic');
      viewedCases.push(id);
      return reply({data:[{documentId:'caseSynthetic',caseId:'CASE-SYNTHETIC',title:'Exact associated synthetic case',project:{key:'SYNTHETIC',documentId:'projectSynthetic'},functionality:{code:'BUS-1',documentId:id},type:'functional',priority:'medium',steps:'',expectedResult:''}]});
    }
    if (url.origin === 'https://bulk-delete.invalid' && url.pathname.startsWith('/api/functionalities/') && req.method() === 'DELETE') {
      const id = url.pathname.split('/').at(-1); writes.push(id);
      assert.ok(rows.some(row => row.documentId === id), 'DELETE must use persistence documentId, never business code');
      if (hold) await hold;
      if (id === raceId) return reply({error:{message:'Synthetic association conflict',details:{code:'FUNCTIONALITY_HAS_TEST_CASES',caseCount:4,functionalityDocumentId:id}}},409);
      if (id === failId) return reply({error:{message:'Synthetic rejected deletion'}}, 503);
      rows = rows.filter(row => row.documentId !== id);
      return route.fulfill({ status: 204, body: '' });
    }
    unexpected.push(req.method() + ' ' + req.url()); return route.abort();
  });
  await page.goto('https://bulk-delete.invalid/');
  await page.addStyleTag({ content: css });
  await page.addScriptTag({ content: js });
  const reset = async (viewer = false, language = 'es') => {
    rows = [1,2,3].map(n => ({ documentId: `persist${n}`, code: `BUS-${n}`, name: `Synthetic functionality ${n}`, project:{key:'SYNTHETIC'}, module:{name:'Synthetic module'}, status:'backlog', priority:'medium', impactLevel:'medium', probabilityLevel:'medium', sortOrder:n }));
    writes = []; reads = []; failId = undefined; hold = undefined; counts = {persist1:3}; countReads=[]; countFailure=false; raceId=undefined; viewedCases=[];
    await page.evaluate(({viewer,language}) => { window.throwReconciliation = false; return window.mount(viewer, language); }, {viewer,language});
    await expect(page.locator('tr[data-row-key="BUS-3"]')).toBeVisible();
  };
  const select = async n => page.locator(`tr[data-row-key="BUS-${n}"]`).getByRole('checkbox').check();
  const action = () => page.getByRole('button', { name: 'Eliminar seleccionadas', exact: true });
  const dialog = page.getByRole('dialog');
  // Review regressions run before the original acceptance matrix.
  if (process.env.FIX_REVIEW_SCENARIO !== 'reconciliation') {
    await reset(); counts={}; raceId='persist2'; failId='persist3';
    await select(1); await select(2); await select(3); await action().click();
    await dialog.getByRole('button',{name:'Eliminar',exact:true}).click();
    const conflict = page.getByRole('dialog',{name:'No puedes eliminar esta funcionalidad',exact:true});
    await expect(conflict).toBeVisible();
    await expect(conflict).toContainText('BUS-2');
    await expect(page.locator('.ant-message-warning')).toContainText('Eliminadas: 1. No eliminadas: 2.');
    await expect(page.locator('tr[data-row-key="BUS-1"]')).toHaveCount(0);
    for (const id of [2,3]) await expect(page.locator(`tr[data-row-key="BUS-${id}"]`).getByRole('checkbox')).toBeChecked();
    await expect(page.locator('.ant-message-success')).toHaveCount(0);
    assert.deepEqual([...writes].sort(),['persist1','persist2','persist3']);
    await conflict.getByRole('button',{name:'Cancelar',exact:true}).click();
    results.push('review: mixed 204/409/503 reports reconciled 1 deleted/2 remaining alongside actionable conflict');
  }
  await reset(); counts={};
  await page.locator('tr[data-row-key="BUS-1"] button').last().click();
  await expect(dialog).toBeVisible();
  await page.evaluate(() => { window.throwReconciliation = true; });
  await dialog.getByRole('button',{name:'Eliminar',exact:true}).click();
  await expect(page.getByText('No pudimos verificar el resultado. Actualiza la lista antes de volver a intentarlo.',{exact:true})).toBeVisible();
  assert.deepEqual(writes,['persist1']);
  await expect(page.getByText('No pudimos verificar los casos asociados. No se inició la eliminación. Vuelve a intentarlo.',{exact:true})).toHaveCount(0);
  await expect(page.locator('.ant-message-success')).toHaveCount(0);
  results.push('review: post-DELETE reconciliation exception reports unverified, never deletion-not-started or success');
  await reset();
  await page.locator('tr[data-row-key="BUS-1"] button').last().click();
  const blocked = page.getByRole('dialog', {name:'No puedes eliminar esta funcionalidad',exact:true});
  await expect(blocked).toBeVisible({timeout:3000});
  await expect(blocked).toContainText('3 casos de prueba asociados');
  await expect(blocked).toContainText('Tiene casos de prueba asociados. Consúltalos para más detalles.');
  await expect(blocked).not.toContainText('Reasigna');
  await expect(blocked.getByRole('button',{name:'Eliminar',exact:true})).toHaveCount(0);
  await blocked.getByRole('button',{name:'Cancelar',exact:true}).click();
  assert.deepEqual(writes,[]);
  results.push('protected individual: fresh canonical count, actionable block, cancel and zero DELETEs');
  // A mixed selection must be fully preflighted before any DELETE.
  await select(1); await select(2); await action().click();
  await expect(blocked).toBeVisible();
  assert.ok(countReads.includes('persist2'));
  assert.deepEqual(writes,[]);
  await blocked.getByRole('button',{name:'Cancelar',exact:true}).click();
  await expect(page.locator('tr[data-row-key="BUS-1"]').getByRole('checkbox')).toBeChecked();
  await expect(page.locator('tr[data-row-key="BUS-2"]').getByRole('checkbox')).toBeChecked();
  results.push('mixed protected bulk: preflight all, zero DELETEs, rows and selection retained');

  await reset(); counts={}; await select(1); await select(2); await action().click();
  await expect(page.getByRole('dialog')).toContainText('2 funcionalidades');
  counts={persist2:2};
  await page.getByRole('dialog').getByRole('button',{name:'Eliminar',exact:true}).click();
  await expect(blocked).toBeVisible();
  await expect(blocked).toContainText('2 casos de prueba asociados');
  assert.deepEqual(writes,[]);
  await blocked.getByRole('button',{name:'Cancelar',exact:true}).click();
  results.push('bulk confirmation rechecks entire selection before any DELETE after a new association');

  await reset(); countFailure=true;
  await page.locator('tr[data-row-key="BUS-1"] button').last().click();
  await expect(page.getByText('No pudimos verificar los casos asociados. No se inició la eliminación. Vuelve a intentarlo.',{exact:true})).toBeVisible();
  assert.deepEqual(writes,[]);
  results.push('failed authorized count fails closed');
  await reset(); counts={}; await select(1); await select(2); await action().click();
  await expect(page.getByRole('dialog')).toBeVisible(); countFailure=true;
  await page.getByRole('dialog').getByRole('button',{name:'Eliminar',exact:true}).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  assert.deepEqual(writes,[]);
  results.push('failed bulk recheck sends zero DELETEs for the entire selection');


  await reset(); counts={};
  await page.locator('tr[data-row-key="BUS-1"] button').last().click();
  const confirm = page.getByRole('dialog',{name:'¿Está seguro de eliminar esta funcionalidad?',exact:true});
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button',{name:'Cancelar',exact:true}).click();
  assert.deepEqual(writes,[]);
  await page.locator('tr[data-row-key="BUS-1"] button').last().click();
  hold=new Promise(resolve=>{release=resolve;});
  await confirm.getByRole('button',{name:'Eliminar',exact:true}).click();
  await expect.poll(()=>writes.length).toBe(1);
  await confirm.locator('.ant-modal-footer button').last().evaluate(el=>{el.click();el.click();});
  assert.deepEqual(writes,['persist1']); release(); hold=undefined;
  await expect(confirm).toBeHidden();
  await expect(page.locator('tr[data-row-key="BUS-1"]')).toHaveCount(0);
  assert.deepEqual(writes,['persist1']);
  results.push('empty individual: ordinary confirmation/cancel, success with empty 204');

  await reset(); counts={}; raceId='persist1';
  await page.locator('tr[data-row-key="BUS-1"] button').last().click();
  await confirm.getByRole('button',{name:'Eliminar',exact:true}).click();
  await expect(blocked).toBeVisible();
  await expect(blocked).toContainText('4 casos de prueba asociados');
  await expect(page.locator('tr[data-row-key="BUS-1"]')).toBeVisible();
  assert.deepEqual(writes,['persist1']);
  await expect(page.locator('.ant-message-success')).toHaveCount(0);
  await blocked.getByRole('button',{name:'Cancelar',exact:true}).click();
  results.push('backend canonical 409 race: actionable block with exact count, no optimistic removal/success');

  await reset(); counts={}; raceId='persist2'; await select(1); await select(2); await action().click();
  await page.getByRole('dialog').getByRole('button',{name:'Eliminar',exact:true}).click();
  await expect(blocked).toBeVisible();
  await expect(blocked).toContainText('BUS-2');
  await expect(page.locator('tr[data-row-key="BUS-1"]')).toHaveCount(0);
  await expect(page.locator('tr[data-row-key="BUS-2"]').getByRole('checkbox')).toBeChecked();
  await expect(page.locator('.ant-message-success')).toHaveCount(0);
  assert.deepEqual([...writes].sort(),['persist1','persist2']);
  await blocked.getByRole('button',{name:'Cancelar',exact:true}).click();
  results.push('bulk 409 race reconciles successful deletion, retains protected selection and actionable conflict');

  await reset(); counts={persist1:'0'};
  await page.locator('tr[data-row-key="BUS-1"] button').last().click();
  await expect.poll(()=>countReads.length).toBe(1);
  await expect(page.getByText('No pudimos verificar los casos asociados. No se inició la eliminación. Vuelve a intentarlo.',{exact:true})).toBeVisible();
  assert.deepEqual(writes,[]);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  results.push('malformed count is not silently accepted as zero');

  await reset(); await page.setViewportSize({width:390,height:844});
  await page.locator('tr[data-row-key="BUS-1"] button').last().click();
  await expect(blocked).toBeVisible(); await page.waitForTimeout(400);
  const container=blocked.locator('.ant-modal-container');
  const box=await container.boundingBox(); assert.ok(box && box.x>=0 && box.x+box.width<=390);
  assert.equal(await container.evaluate(el=>el.scrollWidth>el.clientWidth),false);
  for (const name of ['Cancelar','Ver casos asociados']) {
    const b=await blocked.getByRole('button',{name,exact:true}).boundingBox(); assert.ok(b && b.x>=0 && b.x+b.width<=390);
  }
  await page.screenshot({path:join(scratch,'functionality-delete-blocked-390.png'),animations:'disabled'});
  await blocked.getByRole('button',{name:'Ver casos asociados',exact:true}).click();
  const caseDialog = page.getByRole('dialog',{name:'Ver casos asociados',exact:true});
  await expect(caseDialog).toContainText('Synthetic functionality 1');
  await page.setViewportSize({width:1280,height:1000});
  await expect(caseDialog.getByText('Exact associated synthetic case',{exact:true})).toBeVisible();
  assert.deepEqual(viewedCases,['persist1']); assert.deepEqual(writes,[]);
  await caseDialog.locator('.ant-modal-close').click();
  results.push('390px blocker fits and opens existing case view for exact canonical functionality');

  await reset(true);
  await expect(page.locator('tbody button .anticon-delete')).toHaveCount(0);
  await expect(action()).toHaveCount(0);
  assert.deepEqual(countReads,[]); assert.deepEqual(writes,[]);
  results.push('viewer has no destructive individual or bulk controls');

  await reset(false,'en');
  await page.locator('tr[data-row-key="BUS-1"] button').last().click();
  const english=page.getByRole('dialog',{name:'You cannot delete this functionality',exact:true});
  await expect(english).toContainText('3 associated test cases');
  await expect(english).toContainText('It has associated test cases. View them for more details.');
  await expect(english).not.toContainText('Reassign');
  await english.getByRole('button',{name:'Cancel',exact:true}).click();
  results.push('English protected flow localized');
  await reset(false,'es'); counts={persist1:1};
  await page.locator('tr[data-row-key="BUS-1"] button').last().click();
  await expect(blocked).toContainText('1 caso de prueba asociado');
  await expect(blocked).not.toContainText('1 casos');
  await expect(blocked).toContainText('Tiene casos de prueba asociados. Consúltalos para más detalles.');
  await blocked.getByRole('button',{name:'Cancelar',exact:true}).click();
  assert.deepEqual(writes,[]);
  results.push('Spanish single case uses singular count and consultation copy without DELETEs');
  await reset(false,'en'); counts={persist1:1};
  await page.locator('tr[data-row-key="BUS-1"] button').last().click();
  await expect(english).toContainText('1 associated test case');
  await expect(english).not.toContainText('1 associated test cases');
  await english.getByRole('button',{name:'Cancel',exact:true}).click();
  assert.deepEqual(writes,[]);
  results.push('English single case uses singular count without DELETEs');
  assert.deepEqual(unexpected, []); assert.deepEqual(errors, []);
  console.log(JSON.stringify({results,unexpected,errors},null,2));
} finally {
  release?.(); await browser.close();
  await writeFile(join(scratch,'functionality-delete-guard-results.json'),JSON.stringify({results,unexpected,errors},null,2));
}
