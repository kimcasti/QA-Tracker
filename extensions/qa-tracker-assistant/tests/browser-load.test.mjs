import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {mkdtemp,rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {buildExtension} from './build-fixture.mjs';
const dir=fileURLToPath(new URL('..',import.meta.url));
const scratch=join(process.env.LOCALAPPDATA,'hermes','cache','scratch');
test('unpacked extension loads in isolated Chromium profile with a working panel and no API requests',async t=>{
 const tmp=await mkdtemp(join(scratch,'qa-extension-profile-'));
 const built=await buildExtension('qa-extension-build-');
 let context;
 try{
  context=await chromium.launchPersistentContext(tmp,{channel:'chromium',headless:true,args:['--disable-extensions-except='+built.out,'--load-extension='+built.out],viewport:{width:390,height:844}});
  const requests=[];await context.route(/^https?:/,async route=>{requests.push(route.request().url());await route.abort();});
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:12000}).catch(()=>null);
  assert.ok(worker,'Real Chromium must load the unpacked extension service worker.');
  const id=new URL(worker.url()).hostname;
  const page=await context.newPage();await page.goto('chrome-extension://'+id+'/panel.html');
  // The declared icons ship in the loaded extension and decode with their sizes.
  const icons=await page.evaluate(async()=>{const declared=chrome.runtime.getManifest().icons;const out={};for(const [size,path] of Object.entries(declared)){const response=await fetch(chrome.runtime.getURL(path));const image=await createImageBitmap(await response.blob());out[size]=[response.ok,image.width,image.height];}return out;});
  assert.deepEqual(icons,{16:[true,16,16],32:[true,32,32],48:[true,48,48],128:[true,128,128]});
  await page.getByRole('heading',{name:'¿Qué vas a probar?'}).waitFor();
  await page.getByRole('heading',{name:'Pruebas UAT'}).waitFor();
  await page.getByRole('heading',{name:'Prueba exploratoria'}).waitFor();
  assert.equal(await page.getByLabel('Modo de trabajo').count(),0);
  assert.equal(await page.getByLabel('Enlace de las pruebas').getAttribute('placeholder'),'https://ejemplo.com/uat/identificador');
  assert.equal(await page.getByRole('button',{name:'Abrir pruebas',exact:true}).isDisabled(),true);
  assert.equal(await page.getByRole('button',{name:'Conectar con QA Tracker',exact:true}).isDisabled(),true);
  await page.getByText('QA Tracker Assistant 0.2.0').waitFor();
  assert.equal(await page.locator('input[type=password]').count(),0);
  // La hoja por defecto de Chrome para extensiones pone body a 75 %: el panel debe fijar su propio tamaño base.
  assert.equal(await page.evaluate(()=>getComputedStyle(document.body).fontSize),'15px');
  assert.deepEqual(requests,[]);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const screenshot=join(scratch,'qa-tracker-assistant-unpacked.png');await page.screenshot({path:screenshot});console.log('Unpacked extension screenshot: '+screenshot);
 }finally{if(context)await context.close();await rm(tmp,{recursive:true,force:true});await built.cleanup();}
});
