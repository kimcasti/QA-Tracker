import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const file=new URL('../src/capture.ts',import.meta.url);
async function subject(){
 assert.ok(existsSync(file),'Screenshot helper must exist');
 const result=await build({entryPoints:[fileURLToPath(file)],bundle:true,platform:'node',format:'esm',write:false});
 return import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
}
const image='data:image/jpeg;base64,/9j/2Q==';
// Browser API mocks below test contracts and cleanup only, NOT native capture proof.
function environment({capture=async()=>image,display=async()=>{throw Error('unexpected picker')},active=true,focus=true}={}){
 const saved=new Map();const calls=[];
 function set(key,value){saved.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});}
 set('chrome',{windows:{getCurrent:async()=>(calls.push('window'),{id:41})},tabs:{captureVisibleTab:async(id,options)=>(calls.push(['capture',id,options]),capture())}});
 set('navigator',{userActivation:{isActive:active},mediaDevices:{getDisplayMedia:async options=>(calls.push(['picker',options]),display())}});
 set('Image',class{naturalWidth=32;naturalHeight=24;set src(value){this.value=value;}async decode(){if(this.value==='data:image/png;base64,YmFk')throw Error('decode failed');}});
 set('document',{hasFocus:()=>focus,createElement:()=>{throw Error('unexpected DOM request')}});
 return {calls,restore(){for(const [key,value]of saved){if(value)Object.defineProperty(globalThis,key,value);else delete globalThis[key];}}};
}
test('expired user activation and unfocused panel never open a picker',async()=>{
 for(const guards of [{active:false},{focus:false}]){
  const env=environment({...guards,capture:async()=>{throw Error('activeTab required')}});
  try{const {captureScreenshot}=await subject();await assert.rejects(captureScreenshot,/botón.*enfocado/);assert.equal(env.calls.some(call=>call[0]==='picker'),false);}finally{env.restore();}
 }
});

test('invalid, undecodable, empty and oversized capture payloads never become evidence or trigger another capture',async()=>{
 for(const value of [null,'','data:,','data:image/png;base64,????','data:image/png;base64,YmFk','data:image/png;base64,'+'A'.repeat(16_000_000)]){
  const env=environment({capture:async()=>value});
  try{const {captureScreenshot}=await subject();await assert.rejects(captureScreenshot,/imagen|captura/i);assert.equal(env.calls.some(call=>call[0]==='picker'),false);}finally{env.restore();}
 }
 const env=environment();try{globalThis.Image=class{naturalWidth=0;naturalHeight=0;async decode(){}};const {captureScreenshot}=await subject();await assert.rejects(captureScreenshot,/vacía/);}finally{env.restore();}
});

function streamEnvironment({mode='success',payload=image}={}){
 const stopped=[];const detached=[];
 const tracks=[{kind:'video',readyState:mode==='ended'?'ended':'live',stop(){stopped.push('video');this.readyState='ended';}},{kind:'audio',readyState:'live',stop(){stopped.push('audio');this.readyState='ended';}}];
 const stream={getTracks:()=>tracks,getVideoTracks:()=>tracks.filter(track=>track.kind==='video')};
 const env=environment({capture:async()=>{throw Error('activeTab required')},display:async()=>stream});
 const video={videoWidth:mode==='empty'?0:32,videoHeight:24,play:async()=>{if(mode==='play')throw Error('play failed');if(mode!=='timeout')queueMicrotask(()=>video.onloadeddata?.());},pause:()=>detached.push('pause'),remove:()=>detached.push('remove')};
 document.createElement=tag=>{
  if(tag==='video')return video;
  assert.equal(tag,'canvas');
  return {getContext:()=>mode==='context'?null:{drawImage:()=>{if(mode==='draw')throw Error('draw failure');}},toDataURL:(type,quality)=>{assert.equal(type,'image/jpeg');assert.equal(quality,0.8);assert.deepEqual(stopped,[]);if(mode==='encode')throw Error('encode failure');return payload;}};
 };
 return {...env,stopped,detached,video,tracks};
}

test('native selection reads one frame, stops ALL tracks and detaches video before returning the decoded image',async()=>{
 const env=streamEnvironment();try{const {captureScreenshot}=await subject();assert.equal(await captureScreenshot(),image);assert.deepEqual(env.stopped,['video','audio']);assert.deepEqual(env.detached,['pause','remove']);assert.equal(env.video.srcObject,null);}finally{env.restore();}
});

for(const mode of ['ended','play','empty','context','draw','encode']){
 test(`native selection stops all tracks on ${mode} failure without producing evidence`,async()=>{
  const env=streamEnvironment({mode});try{const {captureScreenshot}=await subject();await assert.rejects(captureScreenshot);assert.deepEqual(env.stopped,['video','audio']);if(mode!=='ended')assert.equal(env.video.srcObject,null);}finally{env.restore();}
 });
}

test('native selection stops all tracks before rejecting a corrupt encoded frame',async()=>{
 const env=streamEnvironment({payload:'data:image/png;base64,YmFk'});try{const {captureScreenshot}=await subject();await assert.rejects(captureScreenshot,/imagen/);assert.deepEqual(env.stopped,['video','audio']);}finally{env.restore();}
});

test('a stalled native frame times out and stops all tracks',async t=>{
 const env=streamEnvironment({mode:'timeout'});try{
  const {captureScreenshot}=await subject();t.mock.timers.enable({apis:['setTimeout']});
  const pending=captureScreenshot();const rejection=assert.rejects(pending,/no produjo una imagen/);
  await new Promise(setImmediate);t.mock.timers.tick(8000);await rejection;
  assert.deepEqual(env.stopped,['video','audio']);assert.equal(env.video.srcObject,null);
 }finally{t.mock.timers.reset();env.restore();}
});

test('unsupported native picker returns an actionable message without adding permissions',async()=>{
 const env=environment({capture:async()=>{throw Error('activeTab required')}});try{delete navigator.mediaDevices.getDisplayMedia;const {captureScreenshot}=await subject();await assert.rejects(captureScreenshot,/icono de la extensión/);}finally{env.restore();}
});

test('permission denial opens an audio-free native picker; cancellation produces no evidence',async()=>{
 const env=environment({capture:async()=>{throw Error('activeTab required')},display:async()=>{throw new DOMException('User cancelled','NotAllowedError')}});
 try{const {captureScreenshot}=await subject();await assert.rejects(captureScreenshot,/cancelada|permiso/i);assert.deepEqual(env.calls.at(-1),['picker',{video:{displaySurface:'browser'},audio:false,monitorTypeSurfaces:'exclude',selfBrowserSurface:'exclude',surfaceSwitching:'exclude',systemAudio:'exclude'}]);}finally{env.restore();}
});

test('uses the panel current window and returns a decoded visible-tab image without opening a picker',async()=>{
 const env=environment();try{const {captureScreenshot}=await subject();assert.equal(await captureScreenshot(),image);assert.deepEqual(env.calls,['window',['capture',41,{format:'jpeg',quality:80}]]);}finally{env.restore();}
});
