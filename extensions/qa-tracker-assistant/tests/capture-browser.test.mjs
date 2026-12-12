import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {build} from 'esbuild';
import {cp,mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const dir=fileURLToPath(new URL('..',import.meta.url));
const scratch=join(process.env.LOCALAPPDATA,'hermes/cache/scratch');
const title='QA_CAPTURE_SYNTHETIC_ONLY_7b65a9';

async function fixture(run,{helper=false}={}){
 const tmp=await mkdtemp(join(scratch,'qa-capture-browser-'));let context;
 try{
  const manifest=JSON.parse(await readFile(join(dir,'manifest.json'),'utf8'));
  // The production permission lists are copied unmodified; never use a real profile.
  await writeFile(join(tmp,'manifest.json'),JSON.stringify(manifest));
  // The manifest declares the extension icons: without the files Chromium refuses to load it.
  await cp(join(dir,'icons'),join(tmp,'icons'),{recursive:true});
  await writeFile(join(tmp,'background.js'),'chrome.runtime.onInstalled.addListener(()=>{});');
  await writeFile(join(tmp,'panel.html'),'<!doctype html><title>Isolated capture harness</title><button id="capture">Capture synthetic tab</button><button id="open">Open side panel</button><script src="capture.js"></script>');
  if(helper){
   await build({stdin:{contents:`import {captureScreenshot} from ${JSON.stringify(join(dir,'src/capture.ts'))}; window.runCapture=captureScreenshot; document.querySelector('#open').onclick=()=>chrome.windows.getCurrent().then(w=>chrome.sidePanel.open({windowId:w.id})); const nativeDisplay=navigator.mediaDevices.getDisplayMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getDisplayMedia=async options=>{const stream=await nativeDisplay(options);window.nativeCaptureTracks=stream.getTracks();window.nativeCaptureSurface=stream.getVideoTracks()[0].getSettings().displaySurface;return stream;}; document.querySelector('#capture').onclick=()=>{window.captureResult=null;window.captureError=null;captureScreenshot().then(value=>window.captureResult=value,error=>window.captureError=error.message);};`,resolveDir:dir,loader:'ts'},bundle:true,outfile:join(tmp,'capture.js')});
  }else await writeFile(join(tmp,'capture.js'),'');
  context=await chromium.launchPersistentContext(join(tmp,'profile'),{channel:process.env.QA_CAPTURE_CHANNEL||'msedge',headless:process.env.QA_CAPTURE_HEADED!=='1',args:['--disable-extensions-except='+tmp,'--load-extension='+tmp,'--auto-select-tab-capture-source-by-title='+title],viewport:{width:800,height:600}});
  let unexpected=0;
  await context.route(/^https?:/,async route=>{
   if(route.request().url()==='https://qa-tracker-client.sandbox.digheontech.com/synthetic-capture')return route.fulfill({contentType:'text/html',body:`<!doctype html><title>${title}</title><style>html,body{margin:0;background:rgb(20,180,80);width:100%;height:100%}</style><h1>Synthetic capture fixture only</h1>`});
   unexpected++;return route.abort();
  });
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:12000});
  const target=await context.newPage();await target.goto('https://qa-tracker-client.sandbox.digheontech.com/synthetic-capture');await target.bringToFront();
  await run({context,worker,target,id:new URL(worker.url()).hostname,tmp});
  assert.equal(unexpected,0,'No network request may escape the local synthetic fixture');
 }finally{if(context)await context.close();await rm(tmp,{recursive:true,force:true,maxRetries:8,retryDelay:250});}
}

test('real side panel captures a consent-selected synthetic tab without activeTab and stops its native stream',()=>fixture(async({context,id,target})=>{
 const opener=await context.newPage();await opener.goto('chrome-extension://'+id+'/panel.html');await opener.locator('#open').click();
 const session=await context.newCDPSession(opener);
 const contexts=await opener.evaluate(()=>chrome.runtime.getContexts({contextTypes:['SIDE_PANEL']}));assert.equal(contexts.length,1);
 const openerId=(await session.send('Target.getTargetInfo')).targetInfo.targetId;
 const sideTarget=(await session.send('Target.getTargets')).targetInfos.find(t=>t.url==='chrome-extension://'+id+'/panel.html'&&t.targetId!==openerId);
 assert.ok(sideTarget,'A real SIDE_PANEL extension document must exist');
 const {sessionId}=await session.send('Target.attachToTarget',{targetId:sideTarget.targetId,flatten:false});
 let nextId=1;const pending=new Map();
 session.on('Target.receivedMessageFromTarget',event=>{
  if(event.sessionId!==sessionId)return;const message=JSON.parse(event.message);const entry=pending.get(message.id);if(!entry)return;
  pending.delete(message.id);clearTimeout(entry.timer);message.error?entry.reject(Error(message.error.message)):entry.resolve(message.result);
 });
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=nextId++;const timer=setTimeout(()=>{pending.delete(id);reject(Error('Side-panel CDP timeout: '+method));},10000);pending.set(id,{resolve,reject,timer});session.send('Target.sendMessageToTarget',{sessionId,message:JSON.stringify({id,method,params})}).catch(reject);});
 const evaluate=async expression=>{const response=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(response.exceptionDetails)throw Error(JSON.stringify(response.exceptionDetails));return response.result.value;};
 await target.bringToFront();
 const point=await evaluate(`(()=>{const r=document.querySelector('#capture').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
 await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});
 let result;
 for(let attempt=0;attempt<60;attempt++){
  result=await evaluate(`(async()=>{if(window.captureError)return {error:window.captureError};if(!window.captureResult)return null;const image=new Image();image.src=window.captureResult;await image.decode();const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const ctx=c.getContext('2d');ctx.drawImage(image,0,0);return {width:image.width,height:image.height,pixel:[...ctx.getImageData(image.width/2,image.height-30,1,1).data],surface:window.nativeCaptureSurface,tracks:window.nativeCaptureTracks?.map(t=>({kind:t.kind,state:t.readyState}))};})()`);
  if(result)break;await new Promise(resolve=>setTimeout(resolve,250));
 }
 assert.ok(result,'Side-panel capture must settle');assert.equal(result.error,undefined,result.error);
 assert.equal(result.surface,'browser');assert.deepEqual(result.tracks,[{kind:'video',state:'ended'}]);
 assert.ok(result.width>100&&result.height>100);assert.ok(Math.abs(result.pixel[0]-20)<8&&Math.abs(result.pixel[1]-180)<8&&Math.abs(result.pixel[2]-80)<8,JSON.stringify(result));
 console.log('Real SIDE_PANEL native frame and cleanup: '+JSON.stringify(result));
 await session.send('Target.detachFromTarget',{sessionId});await session.detach();
},{helper:true}));

test('native regression: approved host permission without an activeTab invocation cannot capture',()=>fixture(async({worker})=>{
 const result=await worker.evaluate(async()=>{
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  const permission=await chrome.permissions.getAll();
  try{return {image:await chrome.tabs.captureVisibleTab(tab.windowId,{format:'jpeg',quality:80}),permission};}
  catch(error){return {error:error.message,permission};}
 });
 console.log('Native capture denial: '+result.error);
 assert.match(result.error,/activeTab|all_urls/i);
 assert.ok(!result.permission.permissions.includes('tabs'));
 assert.ok(!result.permission.origins.includes('<all_urls>'));
}));

test('native fallback captures only the explicitly selected synthetic tab and decodes its pixels',()=>fixture(async({context,id})=>{
 const panel=await context.newPage();await panel.goto('chrome-extension://'+id+'/panel.html');await panel.bringToFront();
 await panel.locator('#capture').click();
 await panel.waitForFunction(()=>window.captureResult||window.captureError,{},{timeout:20000});
 const result=await panel.evaluate(async()=>{
  if(window.captureError)return {error:window.captureError};
  const image=new Image();image.src=window.captureResult;await image.decode();
  const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
  const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
  return {width:image.width,height:image.height,pixel:[...ctx.getImageData(image.width/2,image.height-30,1,1).data],format:window.captureResult.slice(0,23),tracks:window.nativeCaptureTracks.map(track=>({kind:track.kind,state:track.readyState})),surface:window.nativeCaptureSurface};
 });
 assert.equal(result.error,undefined,result.error);
 const captureData=await panel.evaluate(()=>window.captureResult);
 await writeFile(join(scratch,'qa-capture-synthetic-frame.jpg'),Buffer.from(captureData.split(',')[1],'base64'));
 assert.ok(result.width>100&&result.height>100);
 assert.ok(Math.abs(result.pixel[0]-20)<8&&Math.abs(result.pixel[1]-180)<8&&Math.abs(result.pixel[2]-80)<8,JSON.stringify(result));
 assert.equal(result.surface,'browser');assert.deepEqual(result.tracks,[{kind:'video',state:'ended'}]);
 console.log('Native decoded synthetic frame: '+JSON.stringify(result));
},{helper:true}));
