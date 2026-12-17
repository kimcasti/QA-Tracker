// Real execution view; synthetic data hooks, no backend/listener/dotenv.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import ts from 'typescript';
import { chromium, expect } from '@playwright/test';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { compile } from '@tailwindcss/node';
import { Scanner } from '@tailwindcss/oxide';
const scratch = process.env.QA_SECURITY_SCRATCH;
assert.ok(scratch && !resolve(scratch).toLowerCase().startsWith(resolve('.').toLowerCase()));
await mkdir(scratch, { recursive: true });
const checks = [], errors = [], outbound = [], notebookRequests = [];
const recoveryScenario=process.env.QA_EXPLORATORY_CREATE_RECOVERY==='1';
let persistedNotebook,quotaError=false,downloads=0;
const bundle = await build({ stdin: { resolveDir: process.cwd(), loader: 'tsx', contents: `
import React from 'react'; import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {ConfigProvider} from 'antd';
import TestExecutionView from './src/components/TestExecutionView';
import {AutomationStatus,TestResult,TestType,ExecutionStatus} from './src/types';
import './src/i18n/i18n';
const base={projectId:'FILTERS',functionalityId:'F1',testType:TestType.FUNCTIONAL,testSteps:'Synthetic steps',expectedResult:'Synthetic expected'};
const cases=[
 ['auto-fail',AutomationStatus.AUTOMATED,TestResult.FAILED],
 ['auto-pass',AutomationStatus.AUTOMATED,TestResult.PASSED],
 ['auto-pending',null,TestResult.NOT_EXECUTED],
 ['manual-fail',AutomationStatus.NOT_AUTOMATED,TestResult.FAILED],
 ['candidate-fail',AutomationStatus.CANDIDATE,TestResult.FAILED],
 ['obsolete-pass',AutomationStatus.OBSOLETE,TestResult.PASSED],
 ['manual-pending',AutomationStatus.NOT_AUTOMATED,TestResult.NOT_EXECUTED]
].map(([id,automationStatus,result],i)=>({...base,id,title:'Synthetic '+id,automationStatus,isAutomated:id.startsWith('auto')||id==='candidate-fail',automationReference:id+'.spec.ts',functionalityId:i<3?'F1':'F2',sortOrder:i,result}));
const results=cases.map(c=>({id:'result-'+c.id,testCaseId:c.id,functionalityId:c.functionalityId,result:c.result,notes:'<p>Retained synthetic evidence</p>'}));
const run={id:'run-1',projectId:'FILTERS',title:'Synthetic filter run',testType:TestType.FUNCTIONAL,status:ExecutionStatus.DRAFT,executionDate:'2026-01-01',tester:'Synthetic QA',selectedModules:['Alpha','Beta'],selectedFunctionalities:['F1','F2'],results};
window.fixture={cases,runs:[run,{...run,id:'run-exploratory',title:'Historical exploration',testType:TestType.EXPLORATORY}],functionalities:[{id:'F1',projectId:'FILTERS',name:'First feature',module:'Alpha',status:'En desarrollo'},{id:'F3',projectId:'FILTERS',name:'No-case functionality',module:'Alpha',status:'En desarrollo'},{id:'F2',projectId:'FILTERS',name:'Second feature',module:'Beta',status:'Completado'}]};
window.writes=[];window.reads=[];window.fixtureRole='owner';
const root=createRoot(document.getElementById('root'));let revision=0;
window.mount=(role='owner')=>{window.fixtureRole=role;const client=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});root.render(<QueryClientProvider key={++revision} client={client}><ConfigProvider theme={{token:{motion:false}}}><TestExecutionView projectId="FILTERS"/></ConfigProvider></QueryClientProvider>);};
` }, bundle: true, write: false, outfile: join(scratch, 'exploratory-planning.js'), platform: 'browser', format: 'iife', loader: { '.webp': 'dataurl' }, jsx: 'automatic', logLevel: 'silent',
  define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: 'https://exploratory-planning.invalid', DEV: false }) },
  plugins: [{ name: 'synthetic-data-boundaries', setup(b) {
    b.onLoad({ filter: /[\\/]hooks[\\/]use(Functionalities|TestCases|TestRunSummaries|TestRuns|Modules|Sprints|Bugs|AutomationImportHistories|ParticipantDirectoryMembers)\.ts$/ }, args => {
      const name = args.path.match(/(use\w+)\.ts$/)[1];
      const data = { useFunctionalities: 'window.fixture.functionalities', useTestCases: 'window.fixture.cases', useTestRunSummaries: 'window.fixture.runs', useModules: 'moduleFixtures', useSprints: 'sprintFixtures' }[name] || 'empty';
      return { loader: 'ts', contents: `const empty=[];const moduleFixtures=[{name:"Alpha"},{name:"Beta"}];const sprintFixtures=[{name:"Synthetic sprint"}];const save=async v=>{window.writes.push(v);const saved={...(v.testRun||v),id:'new-exploratory'};if(window.createReadbackFail){window.fixture.runs.push(saved);throw Object.assign(new Error('Verification read unavailable'),{uncertain:true,documentId:saved.id})}return saved};export function ${name}(){return {data:${data},save,delete:save,saveManyWithSingleRefresh:save}}` };
    });
    b.onLoad({ filter: /[\\/]hooks[\\/]useWorkspaceAccess\.ts$/ }, () => ({ loader: 'ts', resolveDir: process.cwd(), contents: `import {getAccessPermissions} from './src/modules/workspace/utils/accessPermissions';export function useWorkspaceAccess(){const role=window.fixtureRole;return {data:{memberships:[],projects:[]},activeRoleCode:role,...getAccessPermissions(role),projectQuota:{plan:'enterprise',features:{exports:true,ai:false},billing:{planStatus:'active'}}}}` }));
    b.onLoad({ filter: /[\\/]hooks[\\/]useAutomationRunner\.ts$/ }, () => ({ loader: 'ts', contents: `export function useAutomationRunner(){return {inspection:{data:{jobs:[],runners:[],cases:[]}},enqueue:{mutateAsync:async v=>window.writes.push(v)}}}` }));
    b.onLoad({ filter: /[\\/]hooks[\\/]usePublicUatSession\.ts$/ }, () => ({ loader: 'ts', contents: `export function usePublicUatManagementAccess(){return false} export function usePublicUatSessionActions(){return {}} export function usePublicUatSessionStatus(){return {}}` }));
    b.onLoad({ filter: /[\\/]services[\\/]testRunsService\.ts$/ }, async args => {
      const source = await readFile(args.path, 'utf8');
      const ast = ts.createSourceFile(args.path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
      const declaration = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === 'getTestRunById');
      assert.ok(declaration?.body);
      const parameter = declaration.parameters[0].name.getText(ast);
      const replacement = `{window.reads.push(${parameter});if(window.readbackUnavailable)throw new Error('Readback unavailable');return structuredClone(window.fixture.runs.find(r=>r.id===${parameter}));}`;
      return { loader: 'ts', contents: source.slice(0, declaration.body.getStart(ast)) + replacement + source.slice(declaration.body.end) };
    });
  } }] });
const compiler = await compile(await readFile('src/index.css', 'utf8'), { base: resolve('src'), onDependency: () => {} });
const scanner = new Scanner({ sources: [{ base: resolve('src'), pattern: '**/*.{ts,tsx}', negated: false }] });
const css = compiler.build(scanner.scan()) + '\n' + bundle.outputFiles.filter(f => f.path.endsWith('.css')).map(f => f.text).join('\n');
const js = bundle.outputFiles.find(f => f.path.endsWith('.js')).text;
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  page.on('pageerror', error => { errors.push(error.message); console.error('Browser error:', error.message); });
  page.on('console', message => { if (message.type() === 'error') console.error('Browser console:', message.text()); });
  await page.route('**/*', route => {
    if (route.request().isNavigationRequest() && route.request().url() === 'https://exploratory-planning.invalid/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div>' });
    const request=route.request(),url=new URL(request.url());
    if(url.origin==='https://exploratory-planning.invalid' && url.pathname==='/api/test-runs/new-exploratory/exploration' && request.method()==='PUT'){
      const payload=request.postDataJSON().data;
      assert.equal(payload.expectedRevision,persistedNotebook?.revision || 0);
      persistedNotebook={...payload.notebook,revision:payload.expectedRevision+1};
      notebookRequests.push({method:'PUT',revision:payload.expectedRevision});
      return route.fulfill({json:{data:persistedNotebook}});
    }
    if(url.origin==='https://exploratory-planning.invalid' && url.pathname==='/api/test-runs/new-exploratory' && request.method()==='GET'){
      notebookRequests.push({method:'GET',revision:persistedNotebook?.revision});
      return route.fulfill({json:{data:{documentId:'new-exploratory',exploratoryNotebook:persistedNotebook}}});
    }
    // Plan/export endpoints used by runTrackedExport, answered in the browser (no network).
    if(url.origin==='https://exploratory-planning.invalid'){
      if(url.pathname==='/api/pricing'&&request.method()==='GET')return route.fulfill({json:{data:{growth:{priceMonthlyUsd:6,exchangeRate:4150,exchangeRateDate:'2026-12-01'}}}});
      if(url.pathname==='/api/me/project-contexts')return route.fulfill({json:{projects:[{documentId:'proj-doc',key:'FILTERS'}]}});
      if(url.pathname==='/api/plan-access/export'&&request.method()==='POST')return quotaError
        ?route.fulfill({status:403,json:{error:{message:'Has alcanzado el límite de exportaciones de tu plan'}}})
        :route.fulfill({json:{data:{allowed:true,plan:'enterprise',feature:'exports'}}});
      if(url.pathname==='/api/plan-access/export/consume'&&request.method()==='POST')return route.fulfill({json:{data:{usedThisMonth:1,resetAt:null}}});
    }
    outbound.push(request.method() + ' ' + request.url()); return route.abort();
  });
  page.on('download',()=>downloads++);
  await page.goto('https://exploratory-planning.invalid/');
  await page.addStyleTag({ content: css }); await page.addScriptTag({ content: js });

  const choose=async(control,label)=>{
    await control.click();
    const dropdown=page.locator('.ant-select-dropdown:visible').last();
    await dropdown.locator('.ant-select-item-option-content').getByText(label,{exact:true}).click();
  };
  await page.evaluate(()=>window.mount());
  await page.getByRole('button',{name:/Nueva.*(Ejecución|planificación)|New.*(Execution|Test)/i}).first().click();
  await page.locator('#title').fill('Exploratory plan without cases');
  await choose(page.locator('#testType'),'Exploratoria');
  await choose(page.locator('#sprint'),'Synthetic sprint');
  await choose(page.locator('#tester'),'Cliente');
  await page.getByRole('button',{name:'Siguiente',exact:true}).click();
  const dialog=page.getByRole('dialog');
  await expect(dialog.getByText('Cobertura de automatización',{exact:true})).toHaveCount(0);
  await expect(dialog.getByText('Casos incluidos',{exact:true})).toHaveCount(0);
  const modules=dialog.locator('.ant-form-item').filter({has:page.locator('label').filter({hasText:'Módulos relacionados'})}).getByRole('combobox');
  await choose(modules,'Alpha');
  await page.keyboard.press('Escape');
  await expect(dialog.getByText('No-case functionality',{exact:true})).toBeVisible();
  await expect(dialog.getByText('Casos a ejecutar',{exact:true})).toHaveCount(0);
  const noCase=dialog.getByText('No-case functionality',{exact:true}).locator('xpath=ancestor::label[1]').getByRole('checkbox');
  await expect(noCase).toBeEnabled();await expect(noCase).toBeChecked();
  checks.push('Exploratory scope includes unfinished functionality without cases; no automation/case controls');
  for(let i=0;i<3;i++)await page.getByRole('button',{name:'Siguiente',exact:true}).click();
  if(recoveryScenario)await page.evaluate(()=>{window.createReadbackFail=true;window.readbackUnavailable=true});
  await page.getByRole('button',{name:'Crear Ejecución de Pruebas',exact:true}).click();
  if(recoveryScenario){
    const pending=page.getByRole('alert').filter({hasText:'ya fue creada'});
    await expect(pending).toContainText('new-exploratory');
    assert.equal(await page.evaluate(()=>window.writes.length),1);
    await page.getByRole('button',{name:'Verificar ejecución creada',exact:true}).click();
    await expect(pending).toBeVisible();
    await expect(page.getByRole('button',{name:'Verificar ejecución creada',exact:true})).toBeEnabled();
    assert.equal(await page.evaluate(()=>window.writes.length),1);
    await page.evaluate(()=>{window.readbackUnavailable=false});
    await page.getByRole('button',{name:'Verificar ejecución creada',exact:true}).click();
    await expect(page.getByRole('button',{name:/Nueva nota/})).toBeVisible();
    assert.equal(await page.evaluate(()=>window.writes.length),1);
    assert.deepEqual(await page.evaluate(()=>window.reads.filter(id=>id==='new-exploratory')),['new-exploratory','new-exploratory']);
    checks.push('Uncertain creation retains acknowledged ID; failed and successful verification perform reads only, never another create');
  }
  await expect(page.getByRole('button',{name:/Nueva nota/})).toBeVisible();
  const noteScope = await page.getByLabel('Funcionalidad de la nota', { exact: true }).locator('option').evaluateAll(options => options.map(option => option.value).filter(Boolean));
  assert.deepEqual(noteScope.sort(), ['F1', 'F3'], 'The notebook must offer only functionalities selected for this execution, not every project functionality');
  await page.getByRole('button', { name: 'Resumen', exact: true }).click();
  await expect(page.getByRole('table',{name:'Notas por funcionalidad',exact:true})).toHaveCount(0);
  await expect(page.getByText('0 notas',{exact:true})).toBeVisible();
  await page.getByRole('button', { name: 'Bitácora', exact: true }).click();
  const created=await page.evaluate(()=>window.writes[0]);
  assert.equal(created.testRun.testType,'Exploratoria');
  assert.deepEqual(created.testRun.results,[]);assert.deepEqual([...created.testRun.selectedFunctionalities].sort(),['F1','F3']);
  assert.equal(await page.locator('.execution-detail-table').count(),0);
  await page.screenshot({path:join(scratch,'exploratory-real-planning.png'),fullPage:true,animations:'disabled'});
  checks.push('Actual create handler opens actual notebook without materializing any existing automated/manual cases');
  checks.push('Notebook scope and summary exclude unselected project functionalities');
  const noteEditor=page.getByRole('textbox',{name:'Contenido de la nota',exact:true});
  await page.getByLabel('Funcionalidad de la nota',{exact:true}).selectOption('F3');
  await noteEditor.fill('Observación guardada mediante el transporte real');
  await page.getByRole('button',{name:'Guardar nota',exact:true}).click();
  await expect(noteEditor).toBeEmpty();
  await expect(page.getByRole('button',{name:'Guardar nota',exact:true})).toBeDisabled();
  await expect(page.getByRole('button',{name:'Guardar nota',exact:true})).toHaveCSS('background-color','rgb(18, 63, 104)');
  await expect(page.getByRole('button',{name:'Guardar nota',exact:true})).toHaveCSS('background-image','none');
  assert.equal(persistedNotebook.revision,1);
  assert.equal(persistedNotebook.notes[0].functionalityId,'F3');
  assert.match(persistedNotebook.notes[0].contentHtml,/transporte real/);
  await page.getByRole('button',{name:'Resumen',exact:true}).click();
  await expect(page.getByRole('button',{name:'Ver notas de Alpha / No-case functionality',exact:true})).toBeVisible();
  await expect(page.getByRole('table',{name:'Notas por funcionalidad',exact:true})).not.toContainText('Second feature');
  await page.getByRole('button',{name:'Bitácora',exact:true}).click();
  assert.deepEqual(notebookRequests.map(r=>r.method),['PUT','GET']);
  await page.getByRole('button',{name:/Observación.*Observación guardada mediante el transporte real/}).click();
  await noteEditor.fill('Cambio adicional');
  await page.getByRole('button',{name:'Guardar cambios',exact:true}).click();
  await expect(page.getByRole('button',{name:'Guardar cambios',exact:true})).toBeDisabled();
  assert.equal(persistedNotebook.revision,2);
  assert.equal(persistedNotebook.notes.length,1);
  assert.deepEqual(notebookRequests.map(r=>r.revision),[0,1,1,2]);
  checks.push('Actual notebook, parent save handler and real HTTP service verify exact-target readback and consecutive revisions');
  await noteEditor.fill('Borrador que no debe perderse');
  await page.getByRole('button',{name:/Volver$/}).first().click();
  await expect(page.getByRole('dialog',{name:'¿Salir sin guardar los borradores?'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Salir sin guardar',exact:true})).toHaveCSS('background-color','rgb(18, 63, 104)');
  await expect(page.getByRole('button',{name:'Salir sin guardar',exact:true})).toHaveCSS('background-image','none');
  await page.getByRole('button',{name:'Seguir escribiendo',exact:true}).click();
  await expect(noteEditor).toContainText('Borrador que no debe perderse');
  assert.equal(persistedNotebook.revision,2);
  await page.getByRole('button',{name:'Descartar cambios',exact:true}).click();
  await page.getByRole('button',{name:'Descartar borrador',exact:true}).click();
  await expect(noteEditor).toContainText('Cambio adicional');
  checks.push('Leaving through Volver requires explicit confirmation; cancellation preserves draft without writes');
  await page.screenshot({path:join(scratch,'exploratory-real-notebook.png'),fullPage:true,animations:'disabled'});
  await page.getByRole('button',{name:/Volver$/}).first().click();
  const historical=page.locator('tr[data-row-key="run-exploratory"]');
  await historical.getByRole('button',{name:/Continuar|Iniciar|Ver/}).first().click();
  await expect(page.getByRole('button',{name:'Ver resultados históricos',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Ver resultados históricos',exact:true}).click();
  await expect(page.locator('.execution-detail-table')).toBeVisible();
  await expect(page.locator('.execution-detail-table tr[data-row-key]')).toHaveCount(7);
  await expect(page.locator('.execution-detail-table').getByRole('combobox').first()).toBeDisabled();
  checks.push('Historical exploratory results remain accessible and read-only');
  // The legacy results view returns to the notebook first, then to the list.
  await page.getByRole('button',{name:/Volver$/}).first().click();
  await page.getByRole('button',{name:/Volver$/}).first().click();
  // Real downloads. The fixture run has a saved notebook with one note.
  await page.evaluate(()=>{const [base,exploratory]=window.fixture.runs;window.fixture.runs.push({...base,id:'run-notebook',title:'Exploración con bitácora',testType:exploratory.testType,selectedModules:['Alpha'],selectedFunctionalities:['F1'],results:[],
    exploratoryNotebook:{schemaVersion:1,revision:1,state:'active',conclusionsHtml:'',functionalityStates:{},notes:[{id:'saved-1',functionalityId:'F1',type:'Bug',title:'Nota guardada del fixture',contentHtml:'',createdAt:'2026-01-02T10:00:00',updatedAt:'2026-01-02T10:00:00'}]}})});
  const downloadPdf=async trigger=>{
    const [file]=await Promise.all([page.waitForEvent('download'),trigger()]);
    return {name:file.suggestedFilename(),text:(await readFile(await file.path())).toString('latin1')};
  };
  const assertSavedPdf=pdf=>{
    assert.ok(pdf.name.endsWith('.pdf'),pdf.name);assert.ok(pdf.text.startsWith('%PDF'));
    assert.ok(pdf.text.includes('Reporte de exploraci'));assert.ok(pdf.text.includes('Nota guardada del fixture'));
  };
  const notebookRow=()=>page.locator('tr[data-row-key="run-notebook"]');
  const openNotebook=async()=>{await notebookRow().getByRole('button',{name:/Continuar|Iniciar|Ver/}).first().click();await expect(page.getByRole('button',{name:/Nueva nota/})).toBeVisible()};
  const pdfButton=page.getByRole('button',{name:/Descargar PDF$/});
  const editButton=page.getByRole('button',{name:'Editar información',exact:true});

  // Owner: PDF and delete are two actions, so they live in the menu (permissions from the real table).
  await page.evaluate(()=>window.mount('owner'));
  await expect(page.locator('tr[data-row-key="run-1"]').getByRole('button',{name:'Descargar PDF',exact:true})).toHaveCount(0);
  await expect(notebookRow().getByRole('button',{name:'Descargar PDF',exact:true})).toHaveCount(0);
  await notebookRow().getByRole('button',{name:'Más acciones',exact:true}).click();
  await expect(page.getByRole('menuitem',{name:'Eliminar'})).toBeVisible();
  assertSavedPdf(await downloadPdf(()=>page.getByRole('menuitem',{name:'Descargar PDF'}).click()));
  await expect(page.locator('.ant-message').getByText('PDF exportado correctamente').first()).toBeVisible();
  checks.push('Owner: row menu offers Descargar PDF and Eliminar; download is a real .pdf with header and saved note');
  // qa-engineer: one action (no delete), direct button in the row and in the notebook.
  await page.evaluate(()=>window.mount('qa-engineer'));
  await expect(notebookRow().getByRole('button',{name:'Más acciones',exact:true})).toHaveCount(0);
  await expect(notebookRow().getByRole('button',{name:'Eliminar ejecución',exact:true})).toHaveCount(0);
  assertSavedPdf(await downloadPdf(()=>notebookRow().getByRole('button',{name:'Descargar PDF',exact:true}).click()));
  await openNotebook();
  await expect(editButton).toBeVisible();
  assertSavedPdf(await downloadPdf(()=>pdfButton.click()));
  checks.push('qa-engineer: direct PDF button in row and notebook, no delete, can edit; both download');
  // manager: can export but cannot run tests, so no «Editar información».
  await page.evaluate(()=>window.mount('manager'));
  await expect(notebookRow().getByRole('button',{name:'Eliminar ejecución',exact:true})).toHaveCount(0);
  assertSavedPdf(await downloadPdf(()=>notebookRow().getByRole('button',{name:'Descargar PDF',exact:true}).click()));
  await openNotebook();
  await expect(editButton).toHaveCount(0);
  assertSavedPdf(await downloadPdf(()=>pdfButton.click()));
  checks.push('manager: direct PDF button in row and notebook, downloads, no edit');
  // viewer: the API answers 403 to exports, so no PDF entry point is offered at all.
  await page.evaluate(()=>window.mount('viewer'));
  await expect(notebookRow()).toBeVisible();
  await expect(page.locator('tr[data-row-key="run-exploratory"]').getByRole('button',{name:'Descargar PDF',exact:true})).toHaveCount(0);
  await expect(notebookRow().getByRole('button',{name:'Descargar PDF',exact:true})).toHaveCount(0);
  await expect(notebookRow().getByRole('button',{name:'Más acciones',exact:true})).toHaveCount(0);
  await openNotebook();
  await expect(pdfButton).toHaveCount(0);
  await expect(editButton).toHaveCount(0);
  checks.push('viewer: no PDF button in row nor notebook');
  // Draft and quota: owner.
  await page.evaluate(()=>window.mount('owner'));
  await openNotebook();
  await noteEditor.fill('Borrador sin guardar para el PDF');
  const withDraft=await downloadPdf(()=>pdfButton.click());
  await expect(page.locator('.ant-message').getByText('Los borradores sin guardar no se incluyen en el PDF.').first()).toBeVisible();
  assertSavedPdf(withDraft);
  assert.ok(!withDraft.text.includes('Borrador sin guardar'),'Draft text must not be in the PDF');
  await expect(noteEditor).toContainText('Borrador sin guardar para el PDF');
  checks.push('Unsaved draft: notice shown, PDF excludes it, draft stays in the editor');
  quotaError=true;const before=downloads;
  await pdfButton.click();
  await expect(page.locator('.ant-message').getByText('Has alcanzado el límite de exportaciones de tu plan').first()).toBeVisible();
  await page.waitForTimeout(500);assert.equal(downloads,before,'No download when the export quota fails');
  await expect(noteEditor).toContainText('Borrador sin guardar para el PDF');
  quotaError=false;
  checks.push('Quota error shows the real message and produces no download');
  assert.deepEqual(outbound,[]);assert.deepEqual(errors,[]);
  await writeFile(join(scratch,'exploratory-planning-results.json'),JSON.stringify({passed:true,checks,errors,outbound,notebookRequests},null,2));
  console.log(JSON.stringify({passed:true,checks,errors,outbound,notebookRequests},null,2));
}finally{await browser.close()}
