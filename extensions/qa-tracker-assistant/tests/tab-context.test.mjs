import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
const dir=fileURLToPath(new URL('..',import.meta.url)).replaceAll('\\','/');
async function subject(){
 const result=await build({stdin:{contents:`export * from './src/tab-context';export {PROFILES} from './src/core';`,resolveDir:dir,loader:'ts'},bundle:true,platform:'browser',format:'esm',write:false,define:{'import.meta.env':'{}','process.env.NODE_ENV':'"production"'}});
 return import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
}
const fakeTabs=url=>({tabs:{query:async args=>{assert.deepEqual(args,{active:true,currentWindow:true});return [{id:1,url}];}},permissions:{request:()=>{throw Error('no debe pedir permisos')}},scripting:{executeScript:()=>{throw Error('no debe leer la página')}},storage:{session:{get:()=>{throw Error('no debe leer credenciales')}}}});

test('un enlace UAT válido en la pestaña activa se reconoce como uat',async()=>{
 const {describeActiveTab,PROFILES}=await subject();
 const context=await describeActiveTab(PROFILES,fakeTabs('https://qa-tracker.online/uat/token-1'));
 assert.equal(context.kind,'uat');
 assert.equal(context.profile.id,'web-production');
 assert.equal(context.url,'https://qa-tracker.online/uat/token-1');
 assert.equal((await describeActiveTab(PROFILES,fakeTabs('http://localhost:3002/uat/abc/'))).kind,'uat');
});

test('QA Tracker se reconoce como app y extrae la clave del proyecto',async()=>{
 const {describeActiveTab,PROFILES}=await subject();
 const inProject=await describeActiveTab(PROFILES,fakeTabs('https://www.qa-tracker.online/projects/ER_1/about'));
 assert.deepEqual({kind:inProject.kind,id:inProject.profile.id,projectKey:inProject.projectKey},{kind:'app',id:'web-production',projectKey:'ER_1'});
 const outside=await describeActiveTab(PROFILES,fakeTabs('http://localhost:3000/runs'));
 assert.equal(outside.kind,'app');
 assert.equal(outside.profile.id,'local-feature');
 assert.equal('projectKey' in outside,false);
 assert.equal((await describeActiveTab(PROFILES,fakeTabs('http://localhost:3000/projects/mal%20clave/x'))).projectKey,undefined);
 assert.equal((await describeActiveTab(PROFILES,fakeTabs('http://localhost:3000/projects/'+'a'.repeat(65)))).projectKey,undefined);
});

test('cualquier otra pestaña o error es other',async()=>{
 const {describeActiveTab,PROFILES}=await subject();
 for(const url of ['edge://extensions','https://unrelated.example/uat/token','https://www.qa-tracker.online.evil.example/','https://user:pass@www.qa-tracker.online/','',undefined]){
  assert.deepEqual(await describeActiveTab(PROFILES,fakeTabs(url)),{kind:'other'},String(url));
 }
 assert.deepEqual(await describeActiveTab(PROFILES,{tabs:{query:async()=>{throw Error('sin pestañas')}}}),{kind:'other'});
 assert.deepEqual(await describeActiveTab(PROFILES,{tabs:{query:async()=>[]}}),{kind:'other'});
});

function eventSource(){
 const listeners=new Set();
 return {listeners,addListener:fn=>listeners.add(fn),removeListener:fn=>listeners.delete(fn),emit:(...args)=>[...listeners].forEach(fn=>fn(...args))};
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

test('watchActiveTab escucha tres eventos con antirrebote y se puede detener',async()=>{
 const {watchActiveTab}=await subject();
 const browser={tabs:{onActivated:eventSource(),onUpdated:eventSource()},windows:{onFocusChanged:eventSource()}};
 let calls=0;
 const stop=watchActiveTab(()=>calls++,browser);
 browser.tabs.onActivated.emit({tabId:1});
 browser.windows.onFocusChanged.emit(2);
 browser.tabs.onUpdated.emit(1,{url:'https://x'});
 assert.equal(calls,0);
 await wait(300);
 assert.equal(calls,1,'los eventos seguidos se juntan en una sola llamada');
 browser.tabs.onUpdated.emit(1,{title:'solo cambia el título'});
 browser.tabs.onUpdated.emit(1,{favIconUrl:'x'});
 await wait(300);
 assert.equal(calls,1,'onUpdated sin url ni status complete se ignora');
 browser.tabs.onUpdated.emit(1,{status:'loading'});
 await wait(300);
 assert.equal(calls,1);
 browser.tabs.onUpdated.emit(1,{status:'complete'});
 await wait(300);
 assert.equal(calls,2);
 browser.tabs.onActivated.emit({tabId:1});
 stop();
 await wait(300);
 assert.equal(calls,2,'detener cancela la llamada pendiente');
 for(const source of [browser.tabs.onActivated,browser.tabs.onUpdated,browser.windows.onFocusChanged])assert.equal(source.listeners.size,0);
});

test('watchActiveTab ignora eventos que no existen',async()=>{
 const {watchActiveTab}=await subject();
 let calls=0;
 const onActivated=eventSource();
 const stop=watchActiveTab(()=>calls++,{tabs:{onActivated}});
 onActivated.emit({});
 await wait(300);
 assert.equal(calls,1);
 stop();
 assert.doesNotThrow(()=>watchActiveTab(()=>{},{})());
});
