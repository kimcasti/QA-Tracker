// Real notebook + Http transport + API controller/normalizer; only SQL/auth records are in memory.
// No listener, dotenv, real database, upload provider or Jira request.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium, expect } from '@playwright/test';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
// Resolve at runtime so the client compiler does not typecheck the API under the client's tsconfig.
const apiFixtureModule = await import(new URL('../../api/src/utils/exploration-test-fixture.ts', import.meta.url).href);
const { setup } = apiFixtureModule.default || apiFixtureModule;
const scratch=process.env.QA_SECURITY_SCRATCH;
assert.ok(scratch && !resolve(scratch).toLowerCase().startsWith(resolve('.').toLowerCase()));
await mkdir(scratch,{recursive:true});
const f=setup();
const second={...f.functionality,documentId:'functionality-2',code:'FUN-2'};
f.run.selectedFunctionalities=['FUN-1','FUN-2'];
const query=f.strapi.db.query;
f.strapi.db.query=uid=>uid==='api::jira-export.jira-export'?{findOne:async()=>null}:query(uid);
const documents=f.strapi.documents;
f.strapi.documents=uid=>{const repository=documents(uid);return uid==='api::functionality.functionality'?{...repository,findMany:async()=>[f.functionality,second]}:repository};
const bundle=await build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import React from 'react';import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import ExploratoryNotebook from './src/modules/test-runs/components/ExploratoryNotebook';
import {saveExploratoryNotebook} from './src/modules/test-runs/services/testRunsService';
const query=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});
const run={id:'own',projectId:'SYNTHETIC',title:'Synthetic contract',selectedFunctionalities:['FUN-1','FUN-2'],results:[]};
createRoot(document.getElementById('root')).render(<QueryClientProvider client={query}><ExploratoryNotebook run={run} functionalities={[{id:'FUN-1',name:'Registro',module:'Pacientes'},{id:'FUN-2',name:'Consulta',module:'Pacientes'}]} canEdit onSave={data=>saveExploratoryNotebook('own',data,data.revision)} onReload={async()=>{}}/></QueryClientProvider>);
`},bundle:true,write:false,outdir:scratch,platform:'browser',format:'iife',jsx:'automatic',logLevel:'silent',define:{'import.meta.env':JSON.stringify({VITE_API_URL:'https://exploratory-contract.invalid',VITE_USE_SERVICE_AUTH:'false'})}});
const js=bundle.outputFiles.find(file=>file.path.endsWith('.js')).text;
const css=await readFile('src/index.css','utf8');
const requests=[],unexpected=[],errors=[],checks=[];
const browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1280,height:1000}});
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(request.isNavigationRequest()&&url.href==='https://exploratory-contract.invalid/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div>'});
  if(url.origin==='https://exploratory-contract.invalid'&&url.pathname==='/api/test-runs/own/exploration'&&request.method()==='PUT'){
   const data=request.postDataJSON().data;
   const ctx={...f.ctx,request:{method:'PUT',body:{data}}};
   try{await f.controller.exploration(ctx);requests.push({method:'PUT',revision:data.expectedRevision,status:200});return route.fulfill({json:ctx.body})}
   catch(error){requests.push({method:'PUT',revision:data.expectedRevision,status:error.status||400,error:error.message});return route.fulfill({status:error.status||400,json:{error:{message:error.message}}})}
  }
  if(url.origin==='https://exploratory-contract.invalid'&&url.pathname==='/api/test-runs/own'&&request.method()==='GET'){
   requests.push({method:'GET',revision:f.run.exploratoryNotebook?.revision,status:200});
   return route.fulfill({json:{data:{documentId:'own',exploratoryNotebook:f.run.exploratoryNotebook}}});
  }
  unexpected.push(request.method()+' '+request.url());return route.abort();
 });
 await page.goto('https://exploratory-contract.invalid/');
 await page.addScriptTag({content:js});
 for(const file of bundle.outputFiles.filter(file=>file.path.endsWith('.css')))await page.addStyleTag({content:file.text});
 await page.addStyleTag({content:css.replace(/@import[^;]+;/g,'')});
 const editor=page.getByRole('textbox',{name:'Contenido de la nota',exact:true});
 const saveNew=async()=>{const count=await page.locator('.en-history-item').count();await page.getByRole('button',{name:'Guardar nota',exact:true}).click();await expect(page.locator('.en-history-item')).toHaveCount(count+1);await expect(page.getByRole('heading',{name:'Nueva nota',exact:true})).toBeVisible();await expect(editor).toBeEmpty();await expect(editor.locator('img')).toHaveCount(0);await expect(page.getByRole('button',{name:'Guardar nota',exact:true})).toBeDisabled()};
 const saveChanges=async()=>{await page.getByRole('button',{name:'Guardar cambios',exact:true}).click();await expect(page.getByRole('button',{name:'Guardar cambios',exact:true})).toBeDisabled()};
 await editor.fill('Observación sin título');await saveNew();
 assert.equal(f.run.exploratoryNotebook.notes[0].title,'');
 assert.match(f.run.exploratoryNotebook.notes[0].contentHtml,/Observación sin título/);
 checks.push('Optional title survives actual UI → transport → API validation → readback');
 await page.getByRole('button',{name:'Nueva nota',exact:true}).click();
 const image=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=8;c.height=8;return c.toDataURL('image/png')});
 await page.locator('.en-writing input[type=file]').first().setInputFiles({name:'evidence.png',mimeType:'image/png',buffer:Buffer.from(image.split(',')[1],'base64')});
 await expect(editor.locator('img')).toHaveCount(1);await saveNew();
 assert.equal(f.run.exploratoryNotebook.notes[1].title,'');
 assert.match(f.run.exploratoryNotebook.notes[1].contentHtml,/<img/);
 checks.push('Image-first note without title is accepted and sanitized by actual API');
 const firstId=f.run.exploratoryNotebook.notes[0].id;
 await page.getByRole('button',{name:/Nota con evidencia/}).click();
 await page.getByLabel('Funcionalidad de la nota',{exact:true}).selectOption('FUN-2');await saveChanges();
 assert.equal(f.run.exploratoryNotebook.notes[1].functionalityId,'FUN-2');
 assert.equal(f.run.exploratoryNotebook.notes[0].id,firstId);
 assert.equal(f.run.exploratoryNotebook.notes[0].functionalityId,'FUN-1');
 checks.push('Existing note can move to another selected functionality without changing other notes');
 await page.getByRole('button',{name:'Nueva nota',exact:true}).click();
 await page.getByLabel('Tipo de nota',{exact:true}).selectOption('Bug');
 await editor.fill('Bug con referencia manual');
 await page.getByRole('button',{name:'Vincular referencia existente',exact:true}).click();
 await page.getByLabel('Clave del ticket',{exact:true}).fill('QA-123');
 await page.getByLabel('URL del ticket (opcional)',{exact:true}).fill('https://jira.example.test/browse/QA-123');
 await saveNew();
 await page.getByRole('button',{name:/Bug.*Bug con referencia manual/}).click();
 await expect(page.getByRole('link',{name:'QA-123',exact:true})).toBeVisible();
 assert.equal(f.run.exploratoryNotebook.notes[2].jiraIssueKey,'QA-123');
 checks.push('Manual Jira reference is saved by actual API without contacting Jira');
 await page.getByRole('button',{name:'Editar referencia existente',exact:true}).click();
 await page.getByLabel('Clave del ticket',{exact:true}).fill('');
 await page.getByLabel('URL del ticket (opcional)',{exact:true}).fill('');await saveChanges();
 assert.equal(f.run.exploratoryNotebook.notes[2].jiraIssueKey,undefined);
 checks.push('Manual reference can be removed; automatic-export protection tested separately in API suite');
 await page.getByRole('button',{name:'Resumen',exact:true}).click();
 await page.getByRole('button',{name:'Agregar conclusiones',exact:true}).click();
 await page.getByRole('textbox',{name:'Conclusiones',exact:true}).fill('Conclusión escrita por QA');
 await page.getByRole('button',{name:'Guardar conclusiones',exact:true}).click();
 await expect(page.getByRole('button',{name:'Editar conclusiones',exact:true})).toBeVisible();
 assert.equal(f.run.exploratoryNotebook.state,'active');
 assert.match(f.run.exploratoryNotebook.conclusionsHtml,/Conclusión escrita por QA/);
 await page.getByRole('button',{name:'Finalizar exploración',exact:true}).click();
 await page.getByRole('button',{name:'Confirmar finalización',exact:true}).click();
 await expect(page.getByText('Exploración finalizada',{exact:true})).toBeVisible();
 assert.equal(f.run.exploratoryNotebook.state,'completed');assert.equal(f.run.status,'final');
 assert.deepEqual(f.run.results,[{documentId:'historical'}]);
 checks.push('Actual API stores provisional conclusion, then completes notebook without changing historical results');
 assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
 assert.equal(requests.some(request=>request.status!==200),false,JSON.stringify(requests));
 const report={passed:true,boundary:'actual UI + actual HTTP service + actual API controller; in-memory SQL/auth fixtures, no real persistence',checks,requests,unexpected,errors};
 await writeFile(join(scratch,'exploratory-contract-results.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
}catch(error){
 console.error(JSON.stringify({passed:false,checks,requests,unexpected,errors},null,2));
 await writeFile(join(scratch,'exploratory-contract-failure.json'),JSON.stringify({passed:false,checks,requests,unexpected,errors},null,2));
 throw error;
}finally{await browser.close()}
