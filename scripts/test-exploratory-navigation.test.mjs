// Actual application entry/router/shell + actual notebook; offline synthetic hooks only.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import ts from 'typescript';
import { chromium, expect } from '@playwright/test';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { compile } from '@tailwindcss/node';
import { Scanner } from '@tailwindcss/oxide';
const scratch=process.env.QA_SECURITY_SCRATCH;
assert.ok(scratch && !resolve(scratch).toLowerCase().startsWith(resolve('.').toLowerCase()));
await mkdir(scratch,{recursive:true});
const checks=[],errors=[],outbound=[];
const pendingExit=process.env.QA_EXPLORATORY_PENDING_EXIT;
assert.ok(!pendingExit || ['menu','logout','project'].includes(pendingExit));
const bundle = await build({ stdin: { resolveDir: process.cwd(), loader: 'tsx', contents: `import './src/main.tsx';` }, bundle: true, write: false, outfile: join(scratch, 'exploratory-navigation.js'), loader: { '.svg':'dataurl','.png':'dataurl','.jpg':'dataurl','.webp':'dataurl','.ico':'dataurl' }, platform: 'browser', format: 'iife', jsx: 'automatic', logLevel: 'silent',
  define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: 'https://exploratory-planning.invalid', DEV: false }) },
  plugins: [{ name: 'synthetic-data-boundaries', setup(b) {
    b.onLoad({ filter: /[\\/]auth[\\/]context[\\/]AuthSessionProvider\.tsx$/ }, () => ({loader:'tsx',contents:`export function AuthSessionProvider({children}){return children}export function useAuthSession(){return {status:'authenticated',isAuthenticated:true,user:{username:'Synthetic QA',email:'qa@example.test'},logout:()=>{window.logoutCalls++}}}`}));
    b.onLoad({ filter: /CreateProjectModal\.tsx$/ }, () => ({loader:'tsx',contents:'export default function Fixture(){return null}'}));
    b.onLoad({ filter: /[\\/]src[\\/]index\.css$/ }, () => ({loader:'css',contents:''}));
    b.onLoad({ filter: /[\\/]components[\\/](Dashboard|PublicUatSessionPage|FunctionalityList|ProjectManagement|EditProject|QaPlanningPage|StoryMapPage|RegressionCycles|SmokeCycles|TestPlanView|Reports|Settings|AboutView|CreateProjectModal|WhatsAppSupportButton|SuperadminView)\.tsx$/ }, args => ({loader:'tsx',contents:`import React from 'react'; export function WhatsAppSupportButton(){return null} export default function Fixture(){return <div>Fixture ${args.path.split(/[\\/]/).pop().replace('.tsx','')}</div>}`}));

    b.onLoad({ filter: /[\\/]hooks[\\/]use(Functionalities|TestCases|TestRunSummaries|TestRuns|Modules|Sprints|Bugs|AutomationImportHistories|ParticipantDirectoryMembers|Projects|RegressionCycleSummaries|SmokeCycleSummaries)\.ts$/ }, args => {
      const name = args.path.match(/(use\w+)\.ts$/)[1];
      const data = { useProjects: 'window.fixture.projects', useFunctionalities: 'window.fixture.functionalities', useTestCases: 'window.fixture.cases', useTestRunSummaries: 'window.fixture.runs', useModules: 'moduleFixtures', useSprints: 'sprintFixtures' }[name] || 'empty';
      return { loader: 'ts', contents: `const empty=[];const moduleFixtures=[{name:"Alpha"},{name:"Beta"}];const sprintFixtures=[{name:"Synthetic sprint"}];const save=async v=>{window.writes.push(v);const saved={...(v.testRun||v),id:'new-exploratory'};if(window.createReadbackFail){window.fixture.runs.push(saved);throw Object.assign(new Error('Verification read unavailable'),{uncertain:true,documentId:saved.id})}return saved};export function ${name}(){return {data:${data},save,delete:save,saveManyWithSingleRefresh:save}}` };
    });
    b.onLoad({ filter: /[\\/]hooks[\\/]useWorkspaceAccess\.ts$/ }, () => ({ loader: 'ts', contents: `export function useWorkspaceAccess(){return {data:{memberships:[],projects:[]},isOwner:true,isViewer:false,canAccessSettings:true,isSuperAdmin:false,activeRoleName:'Owner',projectQuota:{plan:'enterprise',features:{exports:true,ai:false},billing:{planStatus:'active'}}}}` }));
    b.onLoad({ filter: /[\\/]hooks[\\/]useAutomationRunner\.ts$/ }, () => ({ loader: 'ts', contents: `export function useAutomationRunner(){return {inspection:{data:{jobs:[],runners:[],cases:[]}},enqueue:{mutateAsync:async v=>window.writes.push(v)}}}` }));
    b.onLoad({ filter: /[\\/]hooks[\\/]usePublicUatSession\.ts$/ }, () => ({ loader: 'ts', contents: `export function usePublicUatManagementAccess(){return false} export function usePublicUatSessionActions(){return {}} export function usePublicUatSessionStatus(){return {}}` }));
    b.onLoad({ filter: /[\\/]services[\\/]testRunsService\.ts$/ }, async args => {
      const source = await readFile(args.path, 'utf8');
      const ast = ts.createSourceFile(args.path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
      const declaration = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === 'getTestRunById');
      assert.ok(declaration?.body);
      const parameter = declaration.parameters[0].name.getText(ast);
      const replacement = `{window.reads.push(${parameter});if(window.readbackUnavailable && ${parameter}==='new-exploratory')throw new Error('Readback unavailable');return structuredClone(window.fixture.runs.find(r=>r.id===${parameter}));}`;
      return { loader: 'ts', contents: source.slice(0, declaration.body.getStart(ast)) + replacement + source.slice(declaration.body.end) };
    });
  } }] });

const compiler=await compile(await readFile('src/index.css','utf8'),{base:resolve('src'),onDependency:()=>{}});
const scanner=new Scanner({sources:[{base:resolve('src'),pattern:'**/*.{ts,tsx}',negated:false}]});
const css=compiler.build(scanner.scan())+'\n'+bundle.outputFiles.filter(f=>f.path.endsWith('.css')).map(f=>f.text).join('\n');
const js=bundle.outputFiles.find(f=>f.path.endsWith('.js')).text;
const browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1050},reducedMotion:'reduce'});
 page.on('pageerror',error=>{errors.push(error.message);console.error(error.stack)});
 await page.route('**/*',route=>{
  if(route.request().isNavigationRequest()&&route.request().url().startsWith('https://exploratory-planning.invalid/'))return route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div>'});
  outbound.push(route.request().method()+' '+route.request().url());return route.abort();
 });
 await page.goto('https://exploratory-planning.invalid/projects/FILTERS/testing');
 await page.evaluate(()=>{
  window.fixtureViewer=false;window.writes=[];window.reads=[];window.logoutCalls=0;
  window.fixture={projects:[{id:'FILTERS',documentId:'project-synthetic',name:'Synthetic project',version:'1.0',description:'Synthetic project'}],cases:[],functionalities:[{id:'F1',projectId:'FILTERS',module:'Patients',name:'Registration',status:'En desarrollo'}],runs:[{id:'run-exploratory',projectId:'FILTERS',title:'Synthetic exploratory run',testType:'Exploratoria',status:'En curso',tester:'Synthetic QA',sprint:'Synthetic sprint',environment:'Test',selectedModules:['Patients'],selectedFunctionalities:['F1'],results:[]}]};
 });
 await page.addStyleTag({content:css});await page.addScriptTag({content:js});
 const menu=key=>page.locator('li.ant-menu-item[data-menu-id$="-'+key+'"]');
 const openRun=async()=>{await page.locator('tr[data-row-key="run-exploratory"]').getByRole('button',{name:/Continuar|Iniciar|Ver/}).first().click();await expect(page.getByRole('textbox',{name:'Contenido de la nota',exact:true})).toBeVisible()};
 const editor=page.getByRole('textbox',{name:'Contenido de la nota',exact:true});
 const confirm=page.getByRole('dialog',{name:'¿Salir sin guardar los borradores?'});
 if(pendingExit){
  await page.evaluate(()=>{window.fixture.functionalities[0].module='Alpha';window.createReadbackFail=true;window.readbackUnavailable=true});
  const newPlan=()=>page.getByRole('button',{name:/Nueva.*(Ejecución|planificación)|New.*(Execution|Test)/i}).first().click();
  const choose=async(control,label)=>{await control.click();await page.locator('.ant-select-dropdown:visible').last().locator('.ant-select-item-option-content').getByText(label,{exact:true}).click()};
  await newPlan();
  await page.locator('#title').fill('Acknowledged creation awaiting recovery');
  await choose(page.locator('#testType'),'Exploratoria');
  await choose(page.locator('#sprint'),'Synthetic sprint');
  await choose(page.locator('#tester'),'Cliente');
  await page.getByRole('button',{name:'Siguiente',exact:true}).click();
  const planning=page.getByRole('dialog');
  await choose(planning.locator('.ant-form-item').filter({has:page.locator('label').filter({hasText:'Módulos relacionados'})}).getByRole('combobox'),'Alpha');
  await page.keyboard.press('Escape');
  for(let i=0;i<3;i++)await page.getByRole('button',{name:'Siguiente',exact:true}).click();
  await page.getByRole('button',{name:'Crear Ejecución de Pruebas',exact:true}).click();
  const pending=page.getByRole('alert').filter({hasText:'ya fue creada'});
  await expect(pending).toContainText('new-exploratory');
  assert.equal(await page.evaluate(()=>window.writes.length),1);
  await planning.getByRole('button',{name:'Cancelar',exact:true}).click();
  await expect(planning).toBeHidden();
  await openRun();
  await expect(editor).toBeEmpty();
  const selectedProject=await page.evaluate(()=>localStorage.getItem('qa_tracker_selected_project_id'));
  try{
   if(pendingExit==='menu')await menu('dashboard').click();
   if(pendingExit==='logout'){
    await page.getByRole('button').filter({hasText:'qa@example.test'}).click();
    await page.getByRole('menuitem',{name:/Logout$/}).click();
   }
   if(pendingExit==='project')await page.locator('header .ant-btn').first().click();
   await expect(confirm,`Pending acknowledged creation must guard ${pendingExit} even after a clean run reports false`).toBeVisible({timeout:5000});
   await page.screenshot({path:join(scratch,`pending-${pendingExit}-confirmation.png`),fullPage:true,animations:'disabled'});
   await confirm.getByRole('button',{name:'Seguir escribiendo',exact:true}).click();
   await expect(confirm).toBeHidden();
   await expect(editor).toBeEmpty();
   assert.equal(new URL(page.url()).pathname,'/projects/FILTERS/testing');
   assert.equal(await page.evaluate(()=>window.logoutCalls),0);
   assert.equal(await page.evaluate(()=>localStorage.getItem('qa_tracker_selected_project_id')),selectedProject);
   // Reopen the planner: cancellation must preserve the exact acknowledged ID.
   await page.getByRole('button',{name:/Volver$/}).first().click();
   await newPlan();
   await expect(pending).toContainText('new-exploratory');
   await page.getByRole('button',{name:'Verificar ejecución creada',exact:true}).click();
   await expect(pending).toBeVisible();
   await expect(page.getByRole('button',{name:'Verificar ejecución creada',exact:true})).toBeEnabled();
   assert.deepEqual(await page.evaluate(()=>window.reads.filter(id=>id==='new-exploratory')),['new-exploratory']);
   assert.equal(await page.evaluate(()=>window.writes.length),1,'Recovery must never issue a second create');
   await page.evaluate(()=>{window.readbackUnavailable=false});
   await page.getByRole('button',{name:'Verificar ejecución creada',exact:true}).click();
   await expect(page.getByRole('button',{name:'Nueva nota',exact:true})).toBeVisible();
   assert.deepEqual(await page.evaluate(()=>window.reads.filter(id=>id==='new-exploratory')),['new-exploratory','new-exploratory']);
   assert.equal(await page.evaluate(()=>window.writes.length),1);
   await menu('dashboard').click();
   await expect(page.getByText('Fixture Dashboard',{exact:true})).toBeVisible();
   await expect(confirm).toHaveCount(0);
   checks.push(`Pending creation survives clean notebook, ${pendingExit} cancellation and failed recovery; exact ID recovered read-only; successful recovery releases navigation guard`);
  }catch(error){
   await page.screenshot({path:join(scratch,`pending-${pendingExit}-failure.png`),fullPage:true,animations:'disabled'});
   await writeFile(join(scratch,`pending-${pendingExit}-failure.json`),JSON.stringify({passed:false,error:error.message,checks,errors,outbound,state:await page.evaluate(()=>({path:location.pathname,writes:window.writes,reads:window.reads,logoutCalls:window.logoutCalls}))},null,2));
   throw error;
  }
 }else{
 await openRun();await editor.fill('Borrador que debe sobrevivir al cancelar');
 const newNoteButton=page.getByRole('button',{name:'Nueva nota',exact:true});
 await expect(newNoteButton).toHaveCSS('background-color','rgb(18, 63, 104)');
 await expect(newNoteButton).toHaveCSS('background-image','none');
 await newNoteButton.hover();
 await expect(newNoteButton).toHaveCSS('background-color','rgb(15, 53, 88)');
 await menu('dashboard').click();
 await expect(confirm).toBeVisible({timeout:5000});
 const exitButton=confirm.getByRole('button',{name:'Salir sin guardar',exact:true});
 await expect(exitButton).toHaveCSS('background-color','rgb(18, 63, 104)');
 await expect(exitButton).toHaveCSS('background-image','none');
 await exitButton.hover();
 await expect(exitButton).toHaveCSS('background-color','rgb(15, 53, 88)');
 checks.push('Notebook and navigation confirmation primary buttons use brand blue without cyan gradients, including hover');
 await page.screenshot({path:join(scratch,'exploratory-workspace-draft-guard.png'),fullPage:true,animations:'disabled'});
 await page.getByRole('button',{name:'Seguir escribiendo',exact:true}).click();
 await expect(editor).toContainText('Borrador que debe sobrevivir al cancelar');
 await expect(confirm).toBeHidden();
 await page.screenshot({path:join(scratch,'exploratory-real-workspace-notebook.png'),fullPage:true,animations:'disabled'});
 assert.equal(new URL(page.url()).pathname,'/projects/FILTERS/testing');
 assert.equal(await page.evaluate(()=>window.writes.length),0);
 checks.push('Actual workspace menu blocks SPA unmount; cancel preserves note with zero writes');
 await menu('functionalities').click();await expect(confirm).toBeVisible();
 await page.getByRole('button',{name:'Salir sin guardar',exact:true}).click();
 await expect(page.getByText('Fixture FunctionalityList',{exact:true})).toBeVisible();
 checks.push('Explicit route confirmation proceeds to selected workspace destination');
 await menu('testing').click();await openRun();await editor.fill('Borrador protegido al retroceder');
 await page.evaluate(()=>history.back());await expect(confirm).toBeVisible();
 await page.getByRole('button',{name:'Seguir escribiendo',exact:true}).click();
 await expect(editor).toContainText('Borrador protegido al retroceder');
 await page.evaluate(()=>history.back());await expect(confirm).toBeVisible();
 await page.getByRole('button',{name:'Salir sin guardar',exact:true}).click();
 await expect(page.getByText('Fixture FunctionalityList',{exact:true})).toBeVisible();
 checks.push('Browser Back uses same cancel/confirm guard rather than losing drafts');
 await menu('testing').click();await openRun();await editor.fill('Borrador protegido al cerrar sesión');
 await page.getByRole('button').filter({hasText:'qa@example.test'}).click();
 await page.getByRole('menuitem',{name:/Logout$/}).click();
 await expect(confirm).toBeVisible();
 assert.equal(await page.evaluate(()=>window.logoutCalls),0);
 await page.getByRole('button',{name:'Seguir escribiendo',exact:true}).click();
 await expect(editor).toContainText('Borrador protegido al cerrar sesión');
 checks.push('Logout confirmation precedes auth/session side effects; cancel keeps session and draft');
 await page.getByRole('button').filter({hasText:'qa@example.test'}).click();
 await page.getByRole('menuitem',{name:/Mis integraciones$/}).click();
 await expect(confirm).toBeVisible();
 await page.getByRole('button',{name:'Seguir escribiendo',exact:true}).click();
 await expect(editor).toContainText('Borrador protegido al cerrar sesión');
 checks.push('User-menu integration routes also respect unsaved drafts');
 const selectedProject=await page.evaluate(()=>localStorage.getItem('qa_tracker_selected_project_id'));
 await page.locator('header .ant-btn').first().click();await expect(confirm).toBeVisible();
 assert.equal(await page.evaluate(()=>localStorage.getItem('qa_tracker_selected_project_id')),selectedProject);
 await page.getByRole('button',{name:'Seguir escribiendo',exact:true}).click();
 await expect(editor).toContainText('Borrador protegido al cerrar sesión');
 checks.push('Exit project confirmation precedes clearing selected-project state');
 await page.getByRole('button',{name:'Descartar cambios',exact:true}).click();
 await page.getByRole('button',{name:'Descartar borrador',exact:true}).click();
 await page.getByRole('button',{name:'Resumen',exact:true}).click();
 await page.getByRole('button',{name:'Agregar conclusiones',exact:true}).click();
 const conclusionEditor=page.getByRole('textbox',{name:'Conclusiones',exact:true});
 await conclusionEditor.fill('Conclusiones provisionales sin guardar');
 await menu('dashboard').click();await expect(confirm).toBeVisible();
 await page.getByRole('button',{name:'Seguir escribiendo',exact:true}).click();
 await expect(conclusionEditor).toContainText('Conclusiones provisionales sin guardar');
 assert.equal(await page.evaluate(()=>window.writes.length),0);
 await page.getByRole('button',{name:'Descartar conclusiones',exact:true}).click();
 checks.push('Unsaved conclusions use the same SPA guard and survive cancellation');
 await menu('dashboard').click();await expect(page.getByText('Fixture Dashboard',{exact:true})).toBeVisible();
 await expect(confirm).toHaveCount(0);
 checks.push('Clean notebook does not block ordinary navigation');
 }
 assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);
 const report={passed:true,checks,errors,outbound};
 await writeFile(join(scratch,'exploratory-navigation-results.json'),JSON.stringify(report,null,2));
 await page.screenshot({path:join(scratch,'exploratory-real-workspace.png'),fullPage:true,animations:'disabled'});
 console.log(JSON.stringify(report,null,2));
}finally{await browser.close()}
