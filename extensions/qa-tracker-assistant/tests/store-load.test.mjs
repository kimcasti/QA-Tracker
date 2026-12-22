import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {buildExtension} from './build-fixture.mjs';
const scratch=join(process.env.LOCALAPPDATA,'hermes','cache','scratch');
test('la variante de tienda carga en Chromium, registra su service worker y muestra Inicio sin errores de consola ni CSP',async()=>{
 const tmp=await mkdtemp(join(scratch,'qa-store-profile-'));
 const built=await buildExtension('qa-store-build-',{store:true});
 let context;
 try{
  context=await chromium.launchPersistentContext(tmp,{channel:'chromium',headless:true,args:['--disable-extensions-except='+built.out,'--load-extension='+built.out],viewport:{width:390,height:844}});
  const requests=[];await context.route(/^https?:/,async route=>{requests.push(route.request().url());await route.abort();});
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:12000}).catch(()=>null);
  assert.ok(worker,'Chromium debe cargar el service worker de la variante de tienda.');
  const id=new URL(worker.url()).hostname;
  const page=await context.newPage();
  const problems=[];
  page.on('console',message=>{if(message.type()==='error'||message.type()==='warning')problems.push(message.type()+': '+message.text());});
  page.on('pageerror',error=>problems.push('pageerror: '+error.message));
  await page.goto('chrome-extension://'+id+'/panel.html');
  await page.getByRole('heading',{name:'¿Qué vas a probar?'}).waitFor();
  await page.getByRole('heading',{name:'Pruebas UAT'}).waitFor();
  await page.getByRole('heading',{name:'Prueba exploratoria'}).waitFor();
  await page.getByText('QA Tracker Assistant 0.2.0').waitFor();
  const manifest=await page.evaluate(()=>chrome.runtime.getManifest());
  assert.deepEqual(manifest.host_permissions,['https://qa-tracker-client.sandbox.digheontech.com/*','https://www.qa-tracker.online/*']);
  // Un enlace UAT local ya no se reconoce como válido en la variante de tienda.
  const input=page.getByLabel('Enlace de las pruebas');
  await input.fill('http://localhost:3002/uat/abcdefghijklmnopqrstuvwxyz123456');
  assert.equal(await page.getByRole('button',{name:'Abrir pruebas',exact:true}).isDisabled(),true);
  await input.fill('https://www.qa-tracker.online/uat/abcdefghijklmnopqrstuvwxyz123456');
  assert.equal(await page.getByRole('button',{name:'Abrir pruebas',exact:true}).isDisabled(),false);
  assert.deepEqual(problems,[]);assert.deepEqual(requests,[]);
 }finally{if(context)await context.close();await rm(tmp,{recursive:true,force:true});await built.cleanup();}
});
