// Cross-repository contract: real exploration handler, synthetic stores, no backend bootstrap.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {chromium} from 'playwright';
const root=fileURLToPath(new URL('../../../',import.meta.url));
const apiRoot=process.env.QA_TRACKER_API_ROOT || path.resolve(root,'../../main-aislado/api');
console.log('Contract harness: importing isolated API fixture (no bootstrap).');
// Use the API's already-installed TS loader. Plain node --test otherwise fails
// on the fixture's extensionless TypeScript imports; no API bootstrap is run.
const apiRequire=createRequire(path.join(apiRoot,'package.json'));
const {register}=apiRequire('tsx/cjs/api');
register();
const {setup,note}=apiRequire(path.join(apiRoot,'src/utils/exploration-test-fixture.ts'));
console.log('Contract harness: API fixture ready.');
const output=path.join(os.homedir(),'AppData/Local/hermes/cache/scratch',`qa-assistant-api-contract-${process.pid}.mjs`);
await build({entryPoints:[path.join(root,'extensions/qa-tracker-assistant/src/core.ts')],outfile:output,bundle:true,platform:'browser',format:'esm',define:{'import.meta.env':'{}','process.env.NODE_ENV':'"production"'}});
const {makeApi}=await import(pathToFileURL(output).href);
function transport(f){
  f.requests=[];
  return async(url,options)=>{
    assert.equal(new URL(url).origin,'http://localhost:1338');
    assert.equal(options.headers.Authorization,'Bearer synthetic-jwt');
    f.requests.push({method:options.method,path:new URL(url).pathname});
    if(options.method==='PUT'){
      assert.equal(new URL(url).pathname,`/api/test-runs/${f.run.documentId}/exploration`);
      f.ctx.request.body=JSON.parse(options.body);
      await f.controller.exploration(f.ctx);
      return Response.json(f.ctx.body);
    }
    assert.equal(new URL(url).pathname,`/api/test-runs/${f.run.documentId}`);
    return Response.json({data:f.run});
  };
}
test('real API accepts extension image notes in the same notebook without changing historic results',async()=>{
  const f=setup();
  const api=makeApi('local','synthetic-jwt',transport(f));
  const first={...note(),contentHtml:'<p>Captura sintética</p><img src="data:image/png;base64,YQ==">'};
  const saved=await api.saveNote(f.run.documentId,first,0);
  assert.equal(saved.revision,1);assert.equal(saved.notes[0].id,first.id);
  assert.match(saved.notes[0].contentHtml,/alt=""/,'Actual server sanitization executed');
  const second=await api.saveNote(f.run.documentId,{...note(),id:'note-two',type:'Observación'},1);
  assert.equal(second.revision,2);assert.equal(second.notes.length,2);
  assert.deepEqual(f.run.results,[{documentId:'historical'}]);
  assert.equal(f.run.status,'draft');assert.equal(f.writes.length,2);
});
test('title-only note persists through the real API and is preserved when pausing',async()=>{
  const f=setup(),api=makeApi('local','synthetic-jwt',transport(f));
  const input={...note(),title:'  Hallazgo solo en título  ',contentHtml:''};
  const saved=await api.saveNote(f.run.documentId,input,0);
  assert.equal(saved.revision,1);assert.equal(saved.notes[0].title,input.title);assert.equal(saved.notes[0].contentHtml,'');
  assert.deepEqual((await api.loadRun(f.run.documentId)).notebook,saved);
  const paused=await api.transitionRun(f.run.documentId,'paused',1);
  assert.equal(paused.notebook.state,'paused');assert.deepEqual(paused.notebook.notes,saved.notes);
  assert.equal(f.writes.length,2);assert.deepEqual(f.run.results,[{documentId:'historical'}]);
});

test('paused real fixture is rejected without writing or resuming the session',async()=>{
  const f=setup();f.run.exploratoryNotebook={schemaVersion:1,revision:0,state:'paused',conclusionsHtml:'',functionalityStates:{},notes:[]};
  const api=makeApi('local','synthetic-jwt',transport(f));
  await assert.rejects(api.saveNote(f.run.documentId,note(),0));
  assert.equal(f.writes.length,0);assert.equal(f.run.exploratoryNotebook.state,'paused');
});

test('image-only untitled PNG and reviewed JPEG persist through the real handler and a new extension client reload',async()=>{
  const browser=await chromium.launch({channel:'msedge',headless:true});
  const context=await browser.newContext();
  const unexpected=[];
  await context.route('**/*',route=>{unexpected.push(route.request().url());return route.abort();});
  try {
    const page=await context.newPage();
    const images=await page.evaluate(()=>{
      const canvas=document.createElement('canvas');canvas.width=32;canvas.height=24;
      const ctx=canvas.getContext('2d');ctx.fillStyle='#abcdef';ctx.fillRect(0,0,32,24);
      ctx.fillStyle='#000';ctx.fillRect(8,6,10,10); // Synthetic reviewed/redacted pixels only.
      return ['image/png','image/jpeg'].map(type=>canvas.toDataURL(type,0.85));
    });
    for(const [index,src] of images.entries()) {
      const f=setup(),api=makeApi('local','synthetic-jwt',transport(f));
      const input={...note(),title:'',type:'Observación',contentHtml:`<p><img src="${src}" alt="Captura revisada" draggable="true" class="evidence-image"></p><p></p>`};
      const saved=await api.saveNote(f.run.documentId,input,0);
      assert.equal(saved.revision,1);assert.equal(saved.notes.length,1);assert.equal(saved.notes[0].title,'');
      assert.equal(saved.notes[0].contentHtml,`<p><img src="${src}" alt="Captura revisada" /></p><p></p>`,'Real sanitizer canonicalizes editor markup without dropping image');
      assert.deepEqual(f.requests.map(item=>item.method),['GET','PUT','GET']);
      const reloaded=await makeApi('local','synthetic-jwt',transport(f)).loadRun(f.run.documentId);
      assert.deepEqual(reloaded.notebook,saved);
      assert.equal(f.writes.length,1);assert.deepEqual(f.run.results,[{documentId:'historical'}]);
      assert.equal(f.run.status,'draft');
      const pixels=await page.evaluate(async src=>{
        const image=new Image();image.src=src;await image.decode();
        const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
        const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
        return {width:image.width,height:image.height,redacted:[...ctx.getImageData(12,10,1,1).data]};
      },src);
      assert.equal(pixels.width,32);assert.equal(pixels.height,24);
      assert.ok(pixels.redacted.slice(0,3).every(value=>value<35),`Fixture ${index} decodes the synthetic redaction`);
      let revision=1;
      for(const state of ['paused','active','completed']) {
        const changed=await api.transitionRun(f.run.documentId,state,revision++);
        assert.equal(changed.notebook.state,state);assert.equal(changed.notebook.revision,revision);
        assert.deepEqual(changed.notebook.notes,saved.notes,'Lifecycle preserves the image-only note exactly');
        assert.equal(changed.status,state==='completed'?'final':'draft');
      }
      assert.equal(f.writes.length,4);assert.deepEqual(f.run.results,[{documentId:'historical'}]);
    }
    assert.deepEqual(unexpected,[]);
  } finally {await context.close();await browser.close();}
});

// Direct-handler probes complement the extension lifecycle round trip above.
async function persistState(f,state){
  const current=f.run.exploratoryNotebook;
  f.ctx.request.body={data:{notebook:{...structuredClone(current),state},expectedRevision:current.revision}};
  await f.controller.exploration(f.ctx);
  assert.deepEqual(f.ctx.body.data,f.run.exploratoryNotebook);
  return f.ctx.body.data;
}
test('real lifecycle pause/resume is state-only and completion persists final status with notes intact',async()=>{
  const f=setup(),api=makeApi('local','synthetic-jwt',transport(f));
  await api.saveNote(f.run.documentId,note(),0);
  const original=structuredClone(f.run.exploratoryNotebook.notes);
  await persistState(f,'paused');
  assert.equal((await api.loadRun(f.run.documentId)).notebook.state,'paused');
  assert.equal(f.run.status,'draft');assert.equal(f.run.exploratoryNotebook.revision,2);
  const before=f.writes.length;
  await assert.rejects(api.saveNote(f.run.documentId,{...note(),id:'paused-edit'},2),error=>error.status===403);
  assert.equal(f.writes.length,before);
  f.ctx.request.body={data:{notebook:{...f.run.exploratoryNotebook,state:'active',notes:[{...note(),title:'Changed while resuming'}]},expectedRevision:2}};
  await assert.rejects(f.controller.exploration(f.ctx),/Resume the exploratory notebook before editing/);
  assert.equal(f.writes.length,before);
  await persistState(f,'active');
  assert.equal((await api.loadRun(f.run.documentId)).notebook.state,'active');
  assert.equal(f.run.exploratoryNotebook.revision,3);assert.deepEqual(f.run.exploratoryNotebook.notes,original);
  await persistState(f,'completed');
  const final=await api.loadRun(f.run.documentId);
  assert.equal(final.status,'final');assert.equal(final.notebook.state,'completed');assert.equal(final.notebook.revision,4);
  assert.deepEqual(final.notebook.notes,original);assert.deepEqual(f.run.results,[{documentId:'historical'}]);
  await assert.rejects(persistState(f,'active'),/read-only/);
  assert.equal(f.writes.length,4);
});
test('real lifecycle commit followed by lost response blocks note and state replay until explicit reload',async()=>{
  const f=setup(),base=transport(f);
  const api=makeApi('local','synthetic-jwt',async(url,options)=>{
    const response=await base(url,options);
    if(options.method==='PUT')throw Error('Synthetic response lost after actual handler commit');
    return response;
  });
  await assert.rejects(api.transitionRun(f.run.documentId,'paused',0),error=>error.uncertain===true);
  assert.equal(f.writes.length,1);assert.equal(f.run.exploratoryNotebook.state,'paused');
  await assert.rejects(api.transitionRun(f.run.documentId,'active',1),error=>error.uncertain===true);
  await assert.rejects(api.saveNote(f.run.documentId,note(),1),error=>error.uncertain===true);
  assert.equal(f.writes.length,1);
  const fresh=await api.loadRun(f.run.documentId);assert.equal(fresh.notebook.revision,1);
  await assert.rejects(api.transitionRun(f.run.documentId,'active',0),error=>error.status===409);
  assert.equal(f.writes.length,1);
  await assert.rejects(api.transitionRun(f.run.documentId,'active',1),error=>error.uncertain===true);
  assert.equal(f.writes.length,2);assert.equal(f.run.exploratoryNotebook.state,'active');
});

test('real API permits state-only completion while paused but rejects stale lifecycle revisions',async()=>{
  const f=setup(),api=makeApi('local','synthetic-jwt',transport(f));
  await api.saveNote(f.run.documentId,note(),0);await persistState(f,'paused');
  f.ctx.request.body={data:{notebook:{...f.run.exploratoryNotebook,state:'active',revision:1},expectedRevision:1}};
  await assert.rejects(f.controller.exploration(f.ctx),error=>error.status===409);
  assert.equal(f.writes.length,2);assert.equal(f.run.exploratoryNotebook.state,'paused');
  await persistState(f,'completed');
  assert.equal(f.run.exploratoryNotebook.revision,3);assert.equal(f.run.status,'final');
});
