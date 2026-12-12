import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {existsSync} from 'node:fs';
import {chromium} from '@playwright/test';
import {fileURLToPath} from 'node:url';
const file=new URL('../src/browser.ts',import.meta.url);
async function subject(){
 assert.ok(existsSync(file),'Browser connection implementation must exist');
 const result=await build({entryPoints:[fileURLToPath(file)],bundle:true,platform:'node',format:'esm',write:false});
 return import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
}
const profile={id:'local',web:'http://localhost:3002',api:'http://localhost:1338',production:false};
test('active-page destination is inferred by exact approved origin without reading credentials or requesting permission',async()=>{
 const subjectModule=await subject();assert.equal(typeof subjectModule.detectActiveProfile,'function','Missing active-URL detection');
 const prod={id:'digheon',web:'https://qa-tracker-client.sandbox.digheontech.com',api:'https://qa-tracker-api.sandbox.digheontech.com',production:true};
 let url=prod.web+'/projects/QA/about';let queries=0;
 const browser={tabs:{query:async args=>{assert.deepEqual(args,{active:true,currentWindow:true});queries++;return [{id:3,url}];}},permissions:{request:()=>{throw Error('Detection must not grant permissions')}},scripting:{executeScript:()=>{throw Error('Detection must not read a token')}}};
 assert.equal((await subjectModule.detectActiveProfile([profile,prod],browser)).id,'digheon');
 for(const other of ['edge://extensions','https://unrelated.example/','https://qa-tracker-client.sandbox.digheontech.com.evil.example/','https://user:pass@qa-tracker-client.sandbox.digheontech.com/']){
  url=other;assert.equal(await subjectModule.detectActiveProfile([profile,prod],browser),undefined);
 }
 url='http://localhost:3002/projects/test';assert.equal((await subjectModule.detectActiveProfile([profile,prod],browser)).id,'local');
 assert.equal(queries,6);
});

test('public-only alias never becomes an exploratory credential origin',async()=>{
 const {profileFromUrl,connect}=await subject();const prod={id:'web-production',web:'https://www.qa-tracker.online',api:'https://api-production-cd96.up.railway.app',production:true,publicUatOrigins:['https://qa-tracker.online']};
 assert.equal(profileFromUrl('https://qa-tracker.online/uat/synthetic',[prod]),undefined);
 assert.equal(profileFromUrl('https://www.qa-tracker.online/runs',[prod]),prod);
 let credentialReads=0;const browser={permissions:{request:async()=>true},tabs:{query:async()=>[{id:1,url:'https://qa-tracker.online/runs'}]},scripting:{executeScript:async()=>{credentialReads++;throw Error('Not allowed')}},storage:{session:{set:async()=>{throw Error('Not allowed')}}}};
 await assert.rejects(()=>connect(prod,true,browser),/pestaña activa/);assert.equal(credentialReads,0);
});

test('connection requests exact origins then rejects an unrelated active tab without executing code',async()=>{
 const {connect}=await subject(); const calls=[];
 const chrome={permissions:{request:async p=>(calls.push(p),true)},tabs:{query:async()=>[{id:1,url:'http://localhost:3000/test'}]},scripting:{executeScript:async()=>{throw Error('must not read unrelated tab')}},storage:{session:{set:async()=>{throw Error('must not store')}}}};
 await assert.rejects(()=>connect(profile,false,chrome),/pestaña activa/);
 assert.deepEqual(calls,[{origins:['http://localhost/*']}]);
});
test('connection keeps JWT in trusted session storage only and reads only the named key',async()=>{
 const {connect}=await subject(); const calls=[];
 const browser={permissions:{request:async()=>true},tabs:{query:async()=>[{id:2,url:profile.web+'/runs'}]},scripting:{executeScript:async p=>{assert.equal(p.world,'ISOLATED');assert.deepEqual(p.target,{tabId:2}); globalThis.sessionStorage={getItem:key=>(assert.equal(key,'qa_tracker_api_jwt'),'fixture-jwt')}; globalThis.location={origin:profile.web}; return [{result:p.func(...(p.args||[]))}];}},storage:{session:{setAccessLevel:async p=>calls.push(p),set:async p=>calls.push(p)}}};
 assert.equal(await connect(profile,false,browser),'fixture-jwt');
 assert.deepEqual(calls,[{accessLevel:'TRUSTED_CONTEXTS'},{connection:{profileId:'local',jwt:'fixture-jwt'}}]);
});
test('injected credential reader rechecks exact origin after navigation race',async()=>{
 const {connect}=await subject();let touched=false;
 const browser={permissions:{request:async()=>true},tabs:{query:async()=>[{id:2,url:profile.web}]},scripting:{executeScript:async p=>{globalThis.location={origin:'http://localhost:3000'};globalThis.sessionStorage={getItem:()=>{touched=true;return 'jwt'}};return [{result:p.func(...(p.args||[]))}];}},storage:{session:{setAccessLevel:async()=>{},set:async()=>{}}}};
 await assert.rejects(()=>connect(profile,false,browser));assert.equal(touched,false);
});

test('sanitizeEvidence keeps a valid Cloudinary image and still strips hostile content',async()=>{
 const result=await build({entryPoints:[fileURLToPath(file)],bundle:true,platform:'browser',format:'iife',globalName:'B',write:false});
 const ok='https://res.cloudinary.com/dpzwma6ep/image/upload/v1/qa-tracker/evidence/ok.png';
 const html=`<p>Texto</p><img src="${ok}" alt="ok" onerror="alert(1)" onload="alert(2)" style="width:1px" srcset="https://example.com/a.png 2x">`
  +`<script>alert(3)</script><svg onload="alert(4)"><circle/></svg><iframe src="https://example.com"></iframe>`
  +`<img src="javascript:alert(5)"><img src="data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="><img src="data:text/html;base64,PGI+eDwvYj4=">`
  +`<img src="https://u:p@res.cloudinary.com/dpzwma6ep/image/upload/cred.png">`;
 const browser=await chromium.launch({channel:'chromium',headless:true});
 try{
  const page=await browser.newPage();await page.setContent('<!doctype html><body></body>');
  await page.addScriptTag({content:result.outputFiles[0].text});
  const out=await page.evaluate(h=>B.sanitizeEvidence(h),html);
  const doc=await page.evaluate(h=>{const d=new DOMParser().parseFromString(h,'text/html');return Array.from(d.querySelectorAll('img')).map(i=>({src:i.getAttribute('src'),attrs:i.getAttributeNames()}));},out);
  assert.deepEqual(doc,[{src:ok,attrs:['src','alt']}],'only the Cloudinary img survives, with src/alt only');
  for(const bad of ['onerror','onload','<script','<svg','<iframe','javascript:','data:','u:p@','style=','srcset'])assert.ok(!out.toLowerCase().includes(bad),bad+' must be gone: '+out);
  assert.match(out,/Texto/);
 }finally{await browser.close();}
});
