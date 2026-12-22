import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import { build } from 'esbuild';
const source = fileURLToPath(new URL('../src/core.ts', import.meta.url));
const output = path.join(os.homedir(), 'AppData/Local/hermes/cache/scratch', `qa-assistant-core-${process.pid}.mjs`);
let core = {};
if (existsSync(source)) {
  await build({entryPoints:[source],outfile:output,bundle:true,platform:'browser',format:'esm',define:{'import.meta.env':'{}','process.env.NODE_ENV':'"production"'}});
  core = await import(pathToFileURL(output).href);
}
test('strict UAT parser rejects repaired, unapproved and malformed links before transport',async()=>{
 let calls=0;const api=core.makeApi('web-production','',async()=>{calls++;throw Error('No transport allowed');});
 const bad=['https:qa-tracker.online/uat/fixture','//qa-tracker.online/uat/fixture','https:///qa-tracker.online/uat/fixture','https://qa-tracker.online\\uat\\fixture','https://qa-tracker.online/uat/a b','https://qa-tracker.online/uat/a\nb','https://qa-tracker.online/uat/a%2Fb','https://qa-tracker.online/uat/a%5Cb','https://qa-tracker.online/uat/%61','https://qa-tracker.online/uat/a?','https://qa-tracker.online/uat/a#','https://user:password@qa-tracker.online/uat/a','https://qa-tracker.online/uat/','https://qa-tracker.online/uat/a/extra','https://qa-tracker.online/uat/../a','https://qa-tracker.online/uat/.','https://qa-tracker.online/uat/..','https://qa-tracker.online/uat/'+ 'a'.repeat(4097),'https://qa-tracker.online.evil.invalid/uat/a','https://evil.invalid/uat/a','http://qa-tracker.online/uat/a','http://arbitrary.invalid/uat/a','https://qa-tracker-client.sandbox.digheontech.com/uat/a','http://localhost:3002/uat/a'];
 for(const url of bad)await assert.rejects(()=>api.loadUat(url));assert.equal(calls,0);
});
test('all explicitly approved UAT frontends resolve only to their pinned APIs',async()=>{
 for(const profile of core.PROFILES){
  for(const origin of [profile.web,...(profile.publicUatOrigins||[])]){
   let calls=0;const token='a._~-'.repeat(819)+'a';assert.equal(token.length,4096);
   const api=core.makeApi(profile.id,'',async(url,options)=>{calls++;assert.equal(url,profile.api+'/api/public-uat/'+token);assert.equal(options.headers.Authorization,undefined);return Response.json({data:{session:{},testRun:{documentId:'fixture',results:[]}}});});
   await api.loadUat(' \t'+origin+'/uat/'+token+'/\n');assert.equal(calls,1);
  }
 }
});

test('verified non-www UAT alias preserves opaque token and pins unauthenticated API',async()=>{
 const calls=[];const api=core.makeApi('web-production','',async(url,options)=>{calls.push({url,options});return Response.json({data:{session:{},testRun:{documentId:'fixture',results:[]}}});});
 await api.loadUat('  https://qa-tracker.online/uat/synthetic.dot_under~dash-token  ');
 assert.equal(calls.length,1);assert.equal(calls[0].url,'https://api-production-cd96.up.railway.app/api/public-uat/synthetic.dot_under~dash-token');
 assert.equal(calls[0].options.headers.Authorization,undefined);assert.equal(calls[0].options.redirect,'error');
});

test('functionality names are read only, project scoped, paginated and never change saved codes',async()=>{
 const calls=[];
 const api=core.makeApi('local','test-token',async(url,options)=>{
  calls.push({url,options});const q=new URL(url).searchParams;
  assert.equal(options.method,'GET');assert.equal(options.headers.Authorization,'Bearer test-token');
  assert.equal(q.get('filters[project][documentId][$eq]'),'project-one');assert.equal(q.get('fields[0]'),'code');assert.equal(q.get('fields[1]'),'name');
  assert.equal(q.get('filters[code][$in][0]'),'AUTH-02');
  const own=(code,name)=>({code,name,project:{documentId:'project-one'}});
  return Response.json({data:q.get('pagination[page]')==='1'?[own('AUTH-02','Inicio de sesión'),own('AUTH-03','Ambigua A'),{code:'AUTH-01',name:'Otro proyecto',project:{documentId:'other'}}]:[own('AUTH-01','Recuperar contraseña'),own('AUTH-03','Ambigua B'),own('AUTH-04',''),own('OUT-OF-SCOPE','No mostrar')],meta:{pagination:{pageCount:2}}});
 });
 assert.equal(typeof api.getFunctionalityNames,'function','Missing project-scoped functionality names');
 const run={project:{documentId:'project-one'},selectedFunctionalities:['AUTH-02','AUTH-01','AUTH-03','AUTH-04']};const before=JSON.stringify(run);
 assert.deepEqual({...await api.getFunctionalityNames(run)},{'AUTH-02':'Inicio de sesión','AUTH-01':'Recuperar contraseña'});
 assert.equal(calls.length,2);assert.equal(JSON.stringify(run),before);
});

test('functionality names never request an unscoped catalog and use bounded batches',async()=>{
 const calls=[];const api=core.makeApi('local','test-token',async(url,options)=>{calls.push(url);assert.equal(options.method,'GET');const q=new URL(url).searchParams;assert.ok(q.get('filters[project][documentId][$eq]'));assert.equal(q.has('filters[code][$in][40]'),false);return Response.json({data:[],meta:{pagination:{pageCount:0}}});});
 assert.equal(typeof api.getFunctionalityNames,'function');
 assert.deepEqual({...await api.getFunctionalityNames({selectedFunctionalities:['AUTH-02']})},{});assert.equal(calls.length,0);
 await api.getFunctionalityNames({project:{documentId:'project-one'},selectedFunctionalities:Array.from({length:41},(_,i)=>'F-'+i)});assert.equal(calls.length,2);
});

test('saves a note into the same revisioned notebook and verifies exact readback', async () => {
  assert.equal(typeof core.makeApi, 'function', 'Missing exploratory transport');
  const notebook = {schemaVersion:1,revision:0,state:'active',conclusionsHtml:'<p>Conservar</p>',functionalityStates:{'F-1':'explored'},notes:[]};
  let run = {documentId:'run-one',title:'Exploración',testType:'exploratory',status:'in_progress',selectedFunctionalities:['F-1'],exploratoryNotebook:notebook};
  const calls=[];
  const fetcher = async (url, options={}) => {
    calls.push({url,options});
    assert.equal(new URL(url).origin, 'http://localhost:1338');
    assert.equal(options.redirect, 'error');
    if (options.method === 'PUT') {
      const {data} = JSON.parse(options.body);
      assert.equal(data.expectedRevision, 0);
      assert.equal(data.notebook.conclusionsHtml, '<p>Conservar</p>');
      assert.deepEqual(data.notebook.functionalityStates, {'F-1':'explored'});
      run = {...run,exploratoryNotebook:{...data.notebook,revision:1}};
      return Response.json({data:run.exploratoryNotebook});
    }
    return Response.json({data:run});
  };
  const api = core.makeApi('local','synthetic-jwt',fetcher);
  const loaded = await api.loadRun('run-one');
  assert.equal(loaded.notebook.revision,0);
  const note={id:'note-one',functionalityId:'F-1',type:'Bug',title:'Título',contentHtml:'<p>Texto</p>',createdAt:'2026-01-01T00:00:00.000Z',updatedAt:'2026-01-01T00:00:00.000Z'};
  const saved = await api.saveNote('run-one',note,0);
  assert.equal(saved.revision,1);
  assert.equal(saved.notes[0].id,'note-one');
  assert.equal(calls.filter(c=>c.options.method==='PUT').length,1);
  assert.equal(calls.at(-1).options.method,'GET');
  assert.equal(calls.at(-1).options.headers.Authorization,'Bearer synthetic-jwt');
});

test('public UAT saves only the selected existing result without an account or finalizing', async () => {
  const session = {documentId:'session-one',status:'active',readOnly:false,expiresAt:'2099-01-01T00:00:00.000Z',allowResultEditing:true,allowCommentEditing:true,allowEvidenceUpload:true};
  let result={documentId:'result-one',result:'not_executed',notes:'<p>Original</p>',evidenceImage:null,testCase:{documentId:'case-one',title:'Caso asignado'}};
  const calls=[];
  const fetcher=async (url,options={})=>{
    calls.push({url,options});
    assert.equal(options.headers.Authorization,undefined,'Public UAT must not leak the workspace JWT');
    if(options.method==='POST'){
      assert.match(url,/\/public-uat\/synthetic-public-link-token\/results\/result-one$/);
      result={...result,...JSON.parse(options.body).data};
      return Response.json({data:result});
    }
    return Response.json({data:{session,testRun:{documentId:'run-uat',status:'in_progress',results:[result]}}});
  };
  const api=core.makeApi('local','synthetic-workspace-token',fetcher);
  assert.equal(typeof api.loadUat,'function','Missing public UAT connection');
  const url='http://localhost:3002/uat/synthetic-public-link-token';
  const before=await api.loadUat(url);
  assert.equal(before.testRun.results[0].documentId,'result-one');
  const after=await api.saveUat(url,'result-one',{result:'passed',notes:'<p>Comprobado</p>'});
  assert.equal(after.testRun.results[0].result,'passed');
  assert.equal(calls.filter(c=>c.options.method==='POST').length,1);
  assert.equal(calls.at(-1).options.method,'GET');
});

test('lists every accessible exploratory page without creating executions', async () => {
  const calls=[];
  const api=core.makeApi('local','synthetic-jwt',async(url,options)=>{
    calls.push({url,options});
    const page=Number(new URL(url).searchParams.get('pagination[page]'));
    assert.equal(new URL(url).searchParams.get('filters[testType][$eq]'),'exploratory');
    return Response.json({data:[{documentId:`run-${page}`,testType:'exploratory',title:`Run ${page}`}],meta:{pagination:{page,pageCount:2}}});
  });
  assert.equal(typeof api.listRuns,'function','Missing execution selector');
  assert.deepEqual((await api.listRuns()).map(r=>r.documentId),['run-1','run-2']);
  assert.equal(calls.length,2);
  assert.ok(calls.every(c=>c.options.method==='GET'));
});

test('a successful write followed by forbidden readback is uncertain and cannot be replayed before reload', async () => {
  const empty={schemaVersion:1,revision:0,state:'active',conclusionsHtml:'',functionalityStates:{},notes:[]};
  let run={documentId:'run-one',testType:'exploratory',status:'in_progress',selectedFunctionalities:['F-1'],exploratoryNotebook:empty};
  let forbid=false, writes=0;
  const fetcher=async(url,options)=>{
    if(options.method==='PUT'){
      writes++;
      run={...run,exploratoryNotebook:{...JSON.parse(options.body).data.notebook,revision:1}};
      forbid=true;
      return Response.json({data:run.exploratoryNotebook});
    }
    if(forbid){forbid=false;return new Response('',{status:403});}
    return Response.json({data:run});
  };
  const api=core.makeApi('local','synthetic-jwt',fetcher);
  const note={id:'stable-note',functionalityId:'F-1',type:'Observación',title:'',contentHtml:'<p>Conservar borrador</p>',createdAt:'2026-01-01T00:00:00.000Z',updatedAt:'2026-01-01T00:00:00.000Z'};
  await assert.rejects(api.saveNote('run-one',note,0),error=>error.uncertain===true);
  await assert.rejects(api.saveNote('run-one',note,0),error=>error.uncertain===true);
  assert.equal(writes,1);
  const fresh=await api.loadRun('run-one');
  assert.equal(fresh.notebook.notes[0].id,note.id);
});

test('never confirms a notebook acknowledgment that dropped the target note', async () => {
  const notebook={schemaVersion:1,revision:0,state:'active',conclusionsHtml:'',functionalityStates:{},notes:[]};
  let revision=0;
  const api=core.makeApi('local','synthetic-jwt',async(url,options)=>{
    if(options.method==='PUT'){revision=1;return Response.json({data:{...notebook,revision}});}
    return Response.json({data:{documentId:'run-one',testType:'exploratory',status:'in_progress',selectedFunctionalities:['F-1'],exploratoryNotebook:{...notebook,revision}}});
  });
  const note={id:'stable-note',functionalityId:'F-1',type:'Bug',title:'Persistir',contentHtml:'<p>No perder</p>',createdAt:'2026-01-01T00:00:00.000Z',updatedAt:'2026-01-01T00:00:00.000Z'};
  await assert.rejects(api.saveNote('run-one',note,0),error=>error.uncertain===true);
});

const emptyBook=()=>({schemaVersion:1,revision:0,state:'active',conclusionsHtml:'',functionalityStates:{},notes:[]});
const noteFixture=()=>({id:'stable-note',functionalityId:'F-1',type:'Observación',title:'',contentHtml:'<p>Prueba</p>',createdAt:'2026-01-01T00:00:00.000Z',updatedAt:'2026-01-01T00:00:00.000Z'});
const runFixture=()=>({documentId:'run-one',testType:'exploratory',status:'in_progress',selectedFunctionalities:['F-1'],exploratoryNotebook:emptyBook()});
const uatFixture=()=>({session:{documentId:'session-one',status:'active',readOnly:false,allowResultEditing:true,allowCommentEditing:true,allowEvidenceUpload:true,expiresAt:'2099-01-01T00:00:00.000Z'},testRun:{documentId:'run-uat',status:'in_progress',results:[{documentId:'result-one',result:'not_executed',notes:'<p>Original</p>',evidenceImage:null}]}});
const uatUrl='http://localhost:3002/uat/synthetic-public-link-token';

test('UAT copies allowlisted primitives without invoking inherited toJSON',async()=>{
  const detail=uatFixture();detail.session.allowCommentEditing=false;
  let hooks=0,body;
  const patch=Object.assign(Object.create({toJSON(){hooks++;return {result:'passed',notes:'UNAUTHORIZED'};}}),{result:'passed'});
  const api=core.makeApi('local','',async(url,options)=>{
    if(options.method==='POST'){
      body=JSON.parse(options.body).data;
      detail.testRun.results[0]={...detail.testRun.results[0],...body};
      return Response.json({data:detail.testRun.results[0]});
    }
    return Response.json({data:detail});
  });
  await api.saveUat(uatUrl,'result-one',patch);
  assert.equal(hooks,0);
  assert.deepEqual(body,{result:'passed'});
  assert.equal(detail.testRun.results[0].notes,'<p>Original</p>');
});

const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
for(const kind of ['note','uat']) for(const timing of ['before','during']) test(`${kind} stale reload started ${timing} write cannot reconcile an uncertain outcome`,async()=>{
  let state=kind==='note'?runFixture():uatFixture(),writes=0,holdNext=false,failRead=false;
  const held=deferred(),posted=deferred(),releasePost=deferred();
  const api=core.makeApi('local','synthetic-jwt',async(url,options)=>{
    if(options.method==='PUT'||options.method==='POST'){
      writes++;const data=JSON.parse(options.body).data;
      if(kind==='note') state={...state,exploratoryNotebook:{...data.notebook,revision:1}};
      else state.testRun.results[0]={...state.testRun.results[0],...data};
      posted.resolve();await releasePost.promise;failRead=true;
      return Response.json({data:kind==='note'?state.exploratoryNotebook:state.testRun.results[0]});
    }
    if(holdNext){holdNext=false;const stale=JSON.stringify(state);await held.promise;return Response.json({data:JSON.parse(stale)});}
    if(failRead){failRead=false;throw Error('Synthetic failed verification');}
    return Response.json({data:state});
  });
  const reload=()=>kind==='note'?api.loadRun('run-one'):api.loadUat(uatUrl);
  const save=()=>kind==='note'?api.saveNote('run-one',noteFixture(),0):api.saveUat(uatUrl,'result-one',{result:'passed'});
  let stale;
  if(timing==='before'){holdNext=true;stale=reload();}
  const saving=save();const rejected=assert.rejects(saving,e=>e.uncertain===true);
  await posted.promise;
  if(timing==='during'){holdNext=true;stale=reload();}
  releasePost.resolve();await rejected;
  held.resolve();await stale;
  await assert.rejects(save(),e=>e.uncertain===true);
  assert.equal(writes,1);
  const fresh=await reload();
  if(kind==='note') assert.equal(fresh.notebook.revision,1);
  else assert.equal(fresh.testRun.results[0].result,'passed');
});

for(const kind of ['note','uat']) for(const timing of ['preflight','acknowledgment']) test(`${kind} snapshots caller input before ${timing} await`,async()=>{
  let state=kind==='note'?runFixture():uatFixture(),body;
  const reached=deferred(),release=deferred();
  const input=kind==='note'?noteFixture():{result:'passed',notes:'<p>Prueba</p>'};
  const original=structuredClone(input);
  const api=core.makeApi('local','synthetic-jwt',async(url,options)=>{
    if(options.method==='PUT'||options.method==='POST'){
      body=JSON.parse(options.body).data;
      if(kind==='note') state={...state,exploratoryNotebook:{...body.notebook,revision:1}};
      else state.testRun.results[0]={...state.testRun.results[0],...body};
      if(timing==='acknowledgment'){reached.resolve();await release.promise;}
      return Response.json({data:kind==='note'?state.exploratoryNotebook:state.testRun.results[0]});
    }
    if(!body && timing==='preflight'){reached.resolve();await release.promise;}
    return Response.json({data:state});
  });
  const saving=kind==='note'?api.saveNote('run-one',input,0):api.saveUat(uatUrl,'result-one',input);
  await reached.promise;
  if(kind==='note'){input.id='mutated-note';input.contentHtml='<p>Mutated</p>';}
  else {input.result='failed';input.notes='<p>Mutated</p>';}
  release.resolve();
  await saving;
  if(kind==='note'){
    assert.equal(body.notebook.notes[0].id,original.id);
    assert.equal(body.notebook.notes[0].contentHtml,original.contentHtml);
  } else assert.deepEqual(body,original);
});

for(const kind of ['note','uat']) test(`${kind} rejects accessor input without invoking getters or writes`,async()=>{
  const input=kind==='note'?noteFixture():{result:'passed'};
  let reads=0,writes=0;
  Object.defineProperty(input,kind==='note'?'contentHtml':'result',{enumerable:true,get(){reads++;return kind==='note'?'<p>Prueba</p>':'passed';}});
  const api=core.makeApi('local','synthetic-jwt',async(url,options)=>{
    if(options.method!=='GET')writes++;
    return Response.json({data:kind==='note'?runFixture():uatFixture()});
  });
  await assert.rejects(kind==='note'?api.saveNote('run-one',input,0):api.saveUat(uatUrl,'result-one',input));
  assert.equal(reads,0);assert.equal(writes,0);
});

for(const kind of ['note','uat']) test(`${kind} reconciliation from an older generation cannot unlock a newer uncertain write`,async()=>{
  let state=kind==='note'?runFixture():uatFixture(),writes=0,holdNext=false,failRead=false;
  const held=deferred();
  const api=core.makeApi('local','synthetic-jwt',async(url,options)=>{
    if(options.method==='PUT'||options.method==='POST'){
      writes++;const data=JSON.parse(options.body).data;
      if(kind==='note') state={...state,exploratoryNotebook:{...data.notebook,revision:data.expectedRevision+1}};
      else state.testRun.results[0]={...state.testRun.results[0],...data};
      failRead=true;
      return Response.json({data:kind==='note'?state.exploratoryNotebook:state.testRun.results[0]});
    }
    if(holdNext){holdNext=false;const stale=JSON.stringify(state);await held.promise;return Response.json({data:JSON.parse(stale)});}
    if(failRead){failRead=false;throw Error('Synthetic failed verification');}
    return Response.json({data:state});
  });
  const reload=()=>kind==='note'?api.loadRun('run-one'):api.loadUat(uatUrl);
  const save=revision=>kind==='note'?api.saveNote('run-one',noteFixture(),revision):api.saveUat(uatUrl,'result-one',{result:'passed'});
  await assert.rejects(save(0),e=>e.uncertain===true);
  holdNext=true;const stale=reload();
  await reload();
  await assert.rejects(save(1),e=>e.uncertain===true);
  held.resolve();await stale;
  await assert.rejects(save(2),e=>e.uncertain===true);
  assert.equal(writes,2);
});

test('note copies a custom prototype without invoking inherited serialization hooks',async()=>{
  let run=runFixture(),hooks=0;
  const input=Object.assign(Object.create({toJSON(){hooks++;throw Error('Unexpected hook');}}),noteFixture());
  const api=core.makeApi('local','synthetic-jwt',async(url,options)=>{
    if(options.method==='PUT'){
      run={...run,exploratoryNotebook:{...JSON.parse(options.body).data.notebook,revision:1}};
      return Response.json({data:run.exploratoryNotebook});
    }
    return Response.json({data:run});
  });
  assert.equal((await api.saveNote('run-one',input,0)).notes[0].id,'stable-note');
  assert.equal(hooks,0);
});

for(const kind of ['note','uat']) test(`${kind} rejects object-valued fields without invoking toJSON`,async()=>{
  let hooks=0,writes=0;
  const object={toJSON(){hooks++;return 'passed';}};
  const input=kind==='note'?{...noteFixture(),contentHtml:object}:{result:object};
  const api=core.makeApi('local','synthetic-jwt',async(url,options)=>{
    if(options.method!=='GET')writes++;
    return Response.json({data:kind==='note'?runFixture():uatFixture()});
  });
  await assert.rejects(kind==='note'?api.saveNote('run-one',input,0):api.saveUat(uatUrl,'result-one',input));
  assert.equal(hooks,0);assert.equal(writes,0);
});

test('simultaneous clicks cannot dispatch two exploratory writes', async()=>{
  let run=runFixture(),writes=0;
  const api=core.makeApi('local','synthetic-jwt',async(url,options)=>{
    await Promise.resolve();
    if(options.method==='PUT'){writes++;run={...run,exploratoryNotebook:{...JSON.parse(options.body).data.notebook,revision:1}};return Response.json({data:run.exploratoryNotebook});}
    return Response.json({data:run});
  });
  const outcomes=await Promise.allSettled([api.saveNote('run-one',noteFixture(),0),api.saveNote('run-one',noteFixture(),0)]);
  assert.equal(writes,1);
  assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1);
});

for (const [label,mutation,patch] of [
  ['readonly',d=>d.session.readOnly=true,{result:'passed'}],
  ['expired',d=>d.session.expiresAt='2000-01-01T00:00:00Z',{result:'passed'}],
  ['invalid expiry',d=>d.session.expiresAt='not-a-date',{result:'passed'}],
  ['revoked',d=>d.session.status='revoked',{result:'passed'}],
  ['completed',d=>d.testRun.status='completed',{result:'passed'}],
  ['completion lock',d=>d.session.completionLocked=true,{result:'passed'}],
  ['result permission',d=>d.session.allowResultEditing=false,{result:'passed'}],
  ['comment permission',d=>d.session.allowCommentEditing=false,{notes:'No autorizado'}],
  ['evidence permission',d=>d.session.allowEvidenceUpload=false,{evidenceImage:'data:image/png;base64,YQ=='}],
  ['unassigned result',d=>d.testRun.results=[],{result:'passed'}],
]) test(`public UAT refuses ${label} before any write`,async()=>{
  const detail=uatFixture();mutation(detail);let writes=0;
  const api=core.makeApi('local','',async(url,options)=>{if(options.method!=='GET')writes++;return Response.json({data:detail});});
  await assert.rejects(api.saveUat(uatUrl,'result-one',patch));assert.equal(writes,0);
});

test('untrusted public URLs never cause a request',async()=>{
  let requests=0;const api=core.makeApi('local','',async()=>{requests++;throw Error('Unexpected network');});
  for(const url of ['https://attacker.example/uat/key','http://localhost:3002/uat/key?redirect=evil','http://user:pass@localhost:3002/uat/key','http://localhost:3002/uat/key#secret','http://localhost:3002/projects/example']) await assert.rejects(api.loadUat(url));
  assert.equal(requests,0);
});

test('title-only note is saved with empty HTML and exact readback',async()=>{
  let run=runFixture(),writes=0;
  const input={...noteFixture(),title:'  Hallazgo solo en título  ',contentHtml:''};
  const api=core.makeApi('local','synthetic-jwt',async(url,options)=>{
    if(options.method==='PUT'){
      writes++;const {data}=JSON.parse(options.body);
      run={...run,exploratoryNotebook:{...data.notebook,revision:1}};
      return Response.json({data:run.exploratoryNotebook});
    }
    return Response.json({data:run});
  });
  const saved=await api.saveNote('run-one',input,0);
  assert.equal(saved.notes[0].title,input.title);assert.equal(saved.notes[0].contentHtml,'');assert.equal(writes,1);
});
for(const variant of ['empty','whitespace','out of scope']) test(`title-only validation still rejects ${variant} before PUT`,async()=>{
  const run=runFixture();let writes=0;
  const api=core.makeApi('local','synthetic-jwt',async(url,options)=>{if(options.method==='PUT')writes++;return Response.json({data:run});});
  const input={...noteFixture(),title:variant==='empty'?'':variant==='whitespace'?' \t ':'Meaningful title',contentHtml:variant==='whitespace'?'<p> </p>':''};
  if(variant==='out of scope')input.functionalityId='FOREIGN';
  await assert.rejects(api.saveNote('run-one',input,0),error=>!error.uncertain);
  assert.equal(writes,0);
});

test('changed exploratory revision and foreign functionality fail before any write',async()=>{
  for(const variant of ['revision','scope','completed']){
    const run=runFixture();if(variant==='revision')run.exploratoryNotebook.revision=1;if(variant==='scope')run.selectedFunctionalities=[];if(variant==='completed')run.status='completed';
    let writes=0;const api=core.makeApi('local','synthetic-jwt',async(url,options)=>{if(options.method!=='GET')writes++;return Response.json({data:run});});
    await assert.rejects(api.saveNote('run-one',noteFixture(),0));assert.equal(writes,0);
  }
});

test('a manual reload reconciles uncertain exploratory writes without adding a new note identity', async()=>{
  let run=runFixture(),writes=0,failRead=false;
  const api=core.makeApi('local','synthetic-jwt',async(url,options)=>{
    if(options.method==='PUT'){
      writes++;const data=JSON.parse(options.body).data;
      run={...run,exploratoryNotebook:{...data.notebook,revision:data.expectedRevision+1}};
      failRead=writes===1;
      return Response.json({data:run.exploratoryNotebook});
    }
    if(failRead){failRead=false;throw Error('Synthetic offline read');}
    return Response.json({data:run});
  });
  await assert.rejects(api.saveNote('run-one',noteFixture(),0),e=>e.uncertain===true);
  const loaded=await api.loadRun('run-one');
  const edited={...noteFixture(),contentHtml:'<p>Edición explícita</p>'};
  const saved=await api.saveNote('run-one',edited,loaded.notebook.revision);
  assert.equal(writes,2);assert.equal(saved.notes.length,1);assert.equal(saved.notes[0].id,'stable-note');
});

test('public result unknown outcome blocks replay until manual reload and never finalizes',async()=>{
  let detail=uatFixture(),writes=0,failRead=false;
  const api=core.makeApi('local','',async(url,options)=>{
    if(options.method==='POST'){
      writes++;detail.testRun.results[0]={...detail.testRun.results[0],...JSON.parse(options.body).data};
      failRead=true;return Response.json({data:detail.testRun.results[0]});
    }
    if(failRead){failRead=false;return new Response('',{status:403});}
    return Response.json({data:detail});
  });
  await assert.rejects(api.saveUat(uatUrl,'result-one',{result:'passed'}),e=>e.uncertain===true);
  await assert.rejects(api.saveUat(uatUrl,'result-one',{result:'passed'}),e=>e.uncertain===true);
  assert.equal(writes,1);assert.equal((await api.loadUat(uatUrl)).testRun.results[0].result,'passed');
});

for(const state of ['final','paused']) test(`exploratory ${state} lifecycle is read-only`,async()=>{
  const run=runFixture();if(state==='final')run.status='final';else run.exploratoryNotebook.state='paused';
  let writes=0;const api=core.makeApi('local','synthetic-jwt',async(url,options)=>{if(options.method!=='GET')writes++;return Response.json({data:run});});
  await assert.rejects(api.saveNote('run-one',noteFixture(),0));assert.equal(writes,0);
});

test('final UAT execution is read-only even if the session claims active',async()=>{
  const detail=uatFixture();detail.testRun.status='final';let writes=0;
  const api=core.makeApi('local','',async(url,options)=>{if(options.method!=='GET')writes++;return Response.json({data:detail});});
  await assert.rejects(api.saveUat(uatUrl,'result-one',{result:'passed'}));assert.equal(writes,0);
});

test('exploratory image-rich notes cannot exceed the backend per-note limit',async()=>{
  let writes=0;const api=core.makeApi('local','synthetic-jwt',async(url,options)=>{if(options.method!=='GET')writes++;return Response.json({data:runFixture()});});
  await assert.rejects(api.saveNote('run-one',{...noteFixture(),contentHtml:'<p>'+ 'a'.repeat(2000001)+'</p>'},0),error=>!error.uncertain);
  assert.equal(writes,0);
});

test('accepts sanitized image HTML from the server while still verifying the target note',async()=>{
  let run=runFixture();
  const api=core.makeApi('local','synthetic-jwt',async(url,options)=>{
    if(options.method==='PUT'){
      const data=JSON.parse(options.body).data;
      const notes=data.notebook.notes.map(n=>({...n,contentHtml:'<p>Captura</p><img src="data:image/png;base64,YQ==" alt="" />'}));
      run={...run,exploratoryNotebook:{...data.notebook,notes,revision:1}};
      return Response.json({data:run.exploratoryNotebook});
    }
    return Response.json({data:run});
  });
  const saved=await api.saveNote('run-one',{...noteFixture(),contentHtml:'<p>Captura</p><img src="data:image/png;base64,YQ==">'},0);
  assert.equal(saved.notes.length,1);assert.match(saved.notes[0].contentHtml,/alt=""/);
});

test('public UAT preserves comments and evidence when only a result changes',async()=>{
  const detail=uatFixture();detail.session.allowCommentEditing=false;detail.session.allowEvidenceUpload=false;
  detail.testRun.results[0].evidenceImage='https://example.test/existing.png';
  let body;
  const api=core.makeApi('local','synthetic-jwt',async(url,options)=>{
    if(options.method==='POST'){
      body=JSON.parse(options.body);detail.testRun.results[0]={...detail.testRun.results[0],...body.data};
      return Response.json({data:detail.testRun.results[0]});
    }
    return Response.json({data:detail});
  });
  const saved=await api.saveUat(uatUrl,'result-one',{result:'passed'});
  assert.deepEqual(body,{data:{result:'passed'}});
  assert.equal(saved.testRun.results[0].notes,'<p>Original</p>');
  assert.equal(saved.testRun.results[0].evidenceImage,'https://example.test/existing.png');
});

test('final serialized UTF8 size including duplicate evidence is checked before public writes',async()=>{
  let writes=0;const api=core.makeApi('local','',async(url,options)=>{if(options.method!=='GET')writes++;return Response.json({data:uatFixture()});});
  const notes='<p>'+ 'á'.repeat(1200000)+'</p>';
  const evidenceImage='data:image/png;base64,'+'A'.repeat(2200000);
  await assert.rejects(api.saveUat(uatUrl,'result-one',{notes,evidenceImage}),e=>e.status===413 && !e.uncertain);
  assert.equal(writes,0);
});

test('workspace operations without a connected session never send a request',async()=>{
  let requests=0;const api=core.makeApi('local','',async()=>{requests++;throw Error('Unexpected network');});
  await assert.rejects(api.listRuns(),e=>e.status===401);
  await assert.rejects(api.loadRun('run-one'),e=>e.status===401);
  assert.equal(requests,0);
});

test('transport works on supported browsers without AbortSignal.timeout',async()=>{
  const original=AbortSignal.timeout;
  try {
    AbortSignal.timeout=undefined;
    const api=core.makeApi('local','synthetic-jwt',async()=>Response.json({data:runFixture()}));
    assert.equal((await api.loadRun('run-one')).documentId,'run-one');
  } finally {AbortSignal.timeout=original;}
});

test('transitionRun writes only the preserved notebook state and verifies final status',async()=>{
  let run=runFixture();run.exploratoryNotebook.notes=[noteFixture()];
  run.exploratoryNotebook.conclusionsHtml='<p>Keep conclusions</p>';
  run.exploratoryNotebook.functionalityStates={'F-1':'explored'};
  const original=structuredClone(run.exploratoryNotebook),calls=[];
  const api=core.makeApi('local','synthetic-jwt',async(url,options)=>{
    calls.push(options.method);
    if(options.method==='PUT'){
      const {data}=JSON.parse(options.body);
      assert.deepEqual(Object.keys(data).sort(),['expectedRevision','notebook']);
      assert.deepEqual(data.notebook,{...original,revision:data.expectedRevision,state:data.notebook.state});
      run={...run,exploratoryNotebook:{...data.notebook,revision:data.expectedRevision+1},status:data.notebook.state==='completed'?'final':run.status};
      return Response.json({data:run.exploratoryNotebook});
    }
    return Response.json({data:run});
  });
  assert.equal(typeof api.transitionRun,'function');
  let revision=0;
  for(const state of ['paused','active','completed']){
    const fresh=await api.transitionRun('run-one',state,revision++);
    assert.equal(fresh.notebook.state,state);assert.equal(fresh.notebook.revision,revision);
    assert.equal(fresh.status,state==='completed'?'final':'in_progress');
  }
  assert.deepEqual(calls,['GET','PUT','GET','GET','PUT','GET','GET','PUT','GET']);
});

for(const scenario of ['invalid state','invalid revision','stale revision','already paused','final run','completed notebook']) test(`transitionRun rejects ${scenario} without PUT`,async()=>{
  const run=runFixture();let writes=0;
  if(scenario==='already paused') run.exploratoryNotebook.state='paused';
  if(scenario==='final run') run.status='final';
  if(scenario==='completed notebook') run.exploratoryNotebook.state='completed';
  const api=core.makeApi('local','synthetic-jwt',async(url,options)=>{if(options.method==='PUT')writes++;return Response.json({data:run});});
  await assert.rejects(api.transitionRun('run-one',scenario==='invalid state'?'invalid':'paused',scenario==='invalid revision'?-1:scenario==='stale revision'?1:0),e=>!e.uncertain);
  assert.equal(writes,0);
});
for(const failure of ['network after commit','ack mismatch','readback forbidden','readback changed','completion status missing']) test(`transitionRun ${failure} is uncertain and blocks both lifecycle and note replay`,async()=>{
  let run=runFixture(),writes=0,failRead=false;
  const target=failure==='completion status missing'?'completed':'paused';
  const api=core.makeApi('local','synthetic-jwt',async(url,options)=>{
    if(options.method==='PUT'){
      writes++;const {data}=JSON.parse(options.body);
      run={...run,exploratoryNotebook:{...data.notebook,revision:data.expectedRevision+1}};
      if(failure==='network after commit')throw Error('Synthetic network failure');
      if(failure==='readback forbidden'||failure==='readback changed')failRead=true;
      return Response.json({data:failure==='ack mismatch'?{...run.exploratoryNotebook,notes:[noteFixture()]}:run.exploratoryNotebook});
    }
    if(failRead){failRead=false;if(failure==='readback forbidden')return new Response('',{status:403});return Response.json({data:{...run,exploratoryNotebook:{...run.exploratoryNotebook,conclusionsHtml:'changed'}}});}
    return Response.json({data:run});
  });
  await assert.rejects(api.transitionRun('run-one',target,0),e=>e.uncertain===true);
  await assert.rejects(api.transitionRun('run-one',target,0),e=>e.uncertain===true);
  await assert.rejects(api.saveNote('run-one',noteFixture(),0),e=>e.uncertain===true);
  assert.equal(writes,1);
  const fresh=await api.loadRun('run-one');assert.equal(fresh.notebook.revision,1);
});
test('transitionRun shares the same-run lock with note writes and only a post-uncertainty reload unlocks',async()=>{
  let run=runFixture(),writes=0,holdNext=false;
  const reached=deferred(),release=deferred(),staleReached=deferred(),releaseStale=deferred();
  const api=core.makeApi('local','synthetic-jwt',async(url,options)=>{
    if(options.method==='PUT'){
      writes++;const {data}=JSON.parse(options.body);
      run={...run,exploratoryNotebook:{...data.notebook,revision:data.expectedRevision+1}};
      reached.resolve();await release.promise;throw Error('Synthetic uncertain outcome');
    }
    if(holdNext){holdNext=false;const stale=structuredClone(run);staleReached.resolve();await releaseStale.promise;return Response.json({data:stale});}
    return Response.json({data:run});
  });
  const pending=api.transitionRun('run-one','paused',0);const rejected=assert.rejects(pending,e=>e.uncertain===true);
  await reached.promise;
  await assert.rejects(api.saveNote('run-one',noteFixture(),0),/guardado en curso/);
  await assert.rejects(api.transitionRun('run-one','completed',0),/guardado en curso/);
  holdNext=true;const stale=api.loadRun('run-one');await staleReached.promise;
  release.resolve();await rejected;releaseStale.resolve();await stale;
  await assert.rejects(api.transitionRun('run-one','active',1),e=>e.uncertain===true);
  assert.equal(writes,1);
  await api.loadRun('run-one');
  const resumed=api.transitionRun('run-one','active',1);
  await assert.rejects(resumed,e=>e.uncertain===true);assert.equal(writes,2);
});
/** API que aplica el guardado y devuelve las conclusiones que decida `rewrite`, como el saneador del servidor. */
function conclusionsApi(rewrite = html => html, state = 'active') {
  let run = runFixture(); run.exploratoryNotebook.state = state;
  const puts = [], calls = [];
  const api = core.makeApi('local','synthetic-jwt',async (url,options) => {
    calls.push(options.method);
    if (options.method === 'PUT') {
      const {data} = JSON.parse(options.body); puts.push(data);
      run = {...run,status:'final',exploratoryNotebook:{...data.notebook,revision:data.expectedRevision+1,conclusionsHtml:rewrite(data.notebook.conclusionsHtml)}};
      return Response.json({data:run.exploratoryNotebook});
    }
    return Response.json({data:run});
  });
  return {api,puts,calls};
}

test('transitionRun sends conclusions with the completion and accepts a server re-serialization',async()=>{
  const sent='<ul data-type="taskList"><li data-checked="false"><p>Todo&nbsp;bien</p></li></ul><p><img src="https://example.com/a.png"></p>';
  const {api,puts,calls}=conclusionsApi(html=>html.replace(' data-type="taskList"','').replace(' data-checked="false"','').replace('&nbsp;','\u00a0').replace('a.png">','a.png" alt="" />'));
  const fresh=await api.transitionRun('run-one','completed',0,sent);
  assert.equal(puts.length,1);assert.equal(puts[0].notebook.state,'completed');assert.equal(puts[0].notebook.conclusionsHtml,sent);
  assert.equal(fresh.status,'final');assert.notEqual(fresh.notebook.conclusionsHtml,sent);
  assert.deepEqual(calls,['GET','PUT','GET']);
});

for (const [name,rewrite] of [['different text',()=>'<p>Otra cosa</p>'],['dropped text',()=>''],['different image',html=>html.replace('a.png','b.png')]]) {
  test(`transitionRun treats an acknowledgment with ${name} in the conclusions as uncertain`,async()=>{
    const {api,puts}=conclusionsApi(rewrite);
    await assert.rejects(api.transitionRun('run-one','completed',0,'<p>Bien</p><img src="https://example.com/a.png">'),e=>e.uncertain===true);
    await assert.rejects(api.transitionRun('run-one','completed',0),e=>e.uncertain===true);
    assert.equal(puts.length,1);
  });
}

test('transitionRun without conclusions still requires an exact acknowledgment',async()=>{
  const {api}=conclusionsApi(()=>'<p></p>');
  await assert.rejects(api.transitionRun('run-one','completed',0),e=>e.uncertain===true);
});

test('transitionRun rejects conclusions outside completion without any request',async()=>{
  for (const target of ['paused','active']) {
    const {api,calls}=conclusionsApi();
    await assert.rejects(api.transitionRun('run-one',target,0,'<p>x</p>'),e=>!e.uncertain&&/al finalizar/.test(e.message));
    assert.deepEqual(calls,[]);
  }
});

test('transitionRun rejects conclusions on a paused notebook without PUT',async()=>{
  const {api,puts}=conclusionsApi(undefined,'paused');
  await assert.rejects(api.transitionRun('run-one','completed',0,'<p>x</p>'),e=>!e.uncertain&&/Reanuda/.test(e.message));
  assert.equal(puts.length,0);
});

test('transitionRun limits conclusions to 100000 characters',async()=>{
  const over=conclusionsApi();
  await assert.rejects(over.api.transitionRun('run-one','completed',0,'a'.repeat(100001)),e=>e.status===413&&!e.uncertain);
  assert.deepEqual(over.calls,[]);
  const limit=conclusionsApi();
  await limit.api.transitionRun('run-one','completed',0,'a'.repeat(100000));
  assert.equal(limit.puts.length,1);
});

test('transitionRun HTTP rejection preserves its actionable status and permits explicit retry',async()=>{
  const run=runFixture();let writes=0;
  const api=core.makeApi('local','synthetic-jwt',async(url,options)=>{if(options.method==='PUT'){writes++;return new Response('',{status:403});}return Response.json({data:run});});
  for(let attempt=0;attempt<2;attempt++) await assert.rejects(api.transitionRun('run-one','paused',0),e=>e.status===403&&!e.uncertain);
  assert.equal(writes,2);
});

test('connections use an explicit trusted profile, local by default and never arbitrary hosts', () => {
  assert.equal(typeof core.getProfile, 'function', 'Missing trusted connection profiles');
  assert.equal(core.getProfile().id, 'local');
  assert.equal(core.getProfile('digheon').api, 'https://qa-tracker-api.sandbox.digheontech.com');
  assert.throws(() => core.getProfile('https://untrusted.example'), /entorno/i);
});

// ---- completeUat: «Finalizar evaluación» ----
const doneFixture=()=>{const d=uatFixture();d.testRun.results[0].result='passed';return d;};
const finished=d=>({...d,session:{...d.session,status:'completed',readOnly:true,completedAt:'2026-01-02T10:00:00.000Z'},testRun:{...d.testRun,status:'final'}});
/** Servidor sintético: `onComplete(detail)` decide la respuesta del POST. */
function completeServer(detail,onComplete){
  const posts=[];let current=detail;
  const fetchImpl=async(url,options)=>{
    assert.equal(options.headers.Authorization,undefined,'Public UAT must not leak the workspace JWT');
    if(options.method==='POST'){posts.push({url,body:options.body});return onComplete({get:()=>current,set:value=>{current=value;}});}
    return Response.json({data:current});
  };
  return {posts,fetchImpl};
}
const accept=server=>{server.set(finished(server.get()));return Response.json({data:server.get()});};

test('completeUat sends one POST with an empty body and confirms completion by readback',async()=>{
  const server=completeServer(doneFixture(),accept);
  const api=core.makeApi('local','',server.fetchImpl);
  const detail=await api.completeUat(uatUrl);
  assert.equal(server.posts.length,1);
  assert.equal(server.posts[0].url,'http://localhost:1338/api/public-uat/synthetic-public-link-token/complete');
  assert.equal(server.posts[0].body,'{}');
  assert.equal(detail.session.status,'completed');
});

test('completeUat refuses before any POST when a result is not_executed or there are no results',async()=>{
  for(const mutate of [d=>{d.testRun.results[0].result='not_executed';},d=>{d.testRun.results=[];}]){
    const detail=doneFixture();mutate(detail);const server=completeServer(detail,accept);
    const api=core.makeApi('local','',server.fetchImpl);
    await assert.rejects(api.completeUat(uatUrl),e=>e.status===400&&e.kind==='validation'&&!e.uncertain);
    assert.equal(server.posts.length,0);
  }
});

for(const [label,mutate] of [
  ['closed',d=>{d.session.readOnly=true;}],
  ['completed',d=>{d.session.status='completed';}],
  ['revoked',d=>{d.session.status='revoked';}],
  ['locked',d=>{d.session.completionLocked=true;}],
  ['final run',d=>{d.testRun.status='final';}],
  ['expired',d=>{d.session.expiresAt='2020-01-01T00:00:00.000Z';}],
]) test(`completeUat refuses a ${label} session with 403 and no POST`,async()=>{
  const detail=doneFixture();mutate(detail);const server=completeServer(detail,accept);
  const api=core.makeApi('local','',server.fetchImpl);
  await assert.rejects(api.completeUat(uatUrl),e=>e.status===403&&!e.uncertain);
  assert.equal(server.posts.length,0);
});

for(const status of [400,403,404]) test(`completeUat treats a server ${status} as a certain failure`,async()=>{
  const server=completeServer(doneFixture(),()=>new Response('',{status}));
  const api=core.makeApi('local','',server.fetchImpl);
  await assert.rejects(api.completeUat(uatUrl),e=>e.status===status&&!e.uncertain);
  assert.equal(server.posts.length,1);
});

test('completeUat is uncertain when the network fails after sending the POST and is never retried by itself',async()=>{
  const server=completeServer(doneFixture(),()=>{throw new TypeError('network down');});
  const api=core.makeApi('local','',server.fetchImpl);
  await assert.rejects(api.completeUat(uatUrl),e=>e.uncertain===true);
  assert.equal(server.posts.length,1);
});

test('completeUat is uncertain on a 5xx, an unexpected acknowledgment or a readback that does not confirm',async()=>{
  const cases={
    '5xx':()=>new Response('',{status:502}),
    'acknowledgment without completed':server=>Response.json({data:server.get()}),
    'readback not completed':server=>Response.json({data:finished(server.get())}),
  };
  for(const [label,onComplete] of Object.entries(cases)){
    const server=completeServer(doneFixture(),onComplete);
    const api=core.makeApi('local','',server.fetchImpl);
    await assert.rejects(api.completeUat(uatUrl),e=>e.uncertain===true,label);
    assert.equal(server.posts.length,1,label);
  }
});

test('completeUat does not POST while a UAT save of the same link is unverified',async()=>{
  let detail=uatFixture(),writes=0,failRead=false,completes=0;
  const api=core.makeApi('local','',async(url,options)=>{
    if(options.method==='POST'&&url.endsWith('/complete')){completes++;return Response.json({data:finished(detail)});}
    if(options.method==='POST'){
      writes++;detail.testRun.results[0]={...detail.testRun.results[0],...JSON.parse(options.body).data};
      failRead=true;return Response.json({data:detail.testRun.results[0]});
    }
    if(failRead){failRead=false;return new Response('',{status:403});}
    return Response.json({data:detail});
  });
  await assert.rejects(api.saveUat(uatUrl,'result-one',{result:'passed'}),e=>e.uncertain===true);
  await assert.rejects(api.completeUat(uatUrl),e=>e.uncertain===true);
  assert.equal(writes,1);assert.equal(completes,0);
});

test('completeUat rejects a second concurrent call for the same link',async()=>{
  let release;const gate=new Promise(resolve=>{release=resolve;});
  const server=completeServer(doneFixture(),async s=>{await gate;return accept(s);});
  const api=core.makeApi('local','',server.fetchImpl);
  const first=api.completeUat(uatUrl);
  await new Promise(resolve=>setTimeout(resolve,20));
  await assert.rejects(api.completeUat(uatUrl));
  release();await first;assert.equal(server.posts.length,1);
});

test('shared code error messages come out in Spanish even with an English browser',async()=>{
 const out=path.join(os.homedir(),'AppData/Local/hermes/cache/scratch',`qa-assistant-i18n-${process.pid}.mjs`);
 const contents="import './i18n-setup';export {parseExploratoryNotebook} from '../../../src/modules/test-runs/services/testRunsService';";
 await build({stdin:{contents,resolveDir:fileURLToPath(new URL('../src',import.meta.url)),loader:'ts'},outfile:out,bundle:true,platform:'browser',format:'esm',define:{'import.meta.env':'{}','process.env.NODE_ENV':'"production"'}});
 const original=Object.getOwnPropertyDescriptor(globalThis,'navigator');
 Object.defineProperty(globalThis,'navigator',{value:{language:'en-US'},configurable:true});
 try{
  const shared=await import(pathToFileURL(out).href);
  assert.throws(()=>shared.parseExploratoryNotebook(null),{message:'La bitácora recibida no tiene un formato válido.'});
 }finally{Object.defineProperty(globalThis,'navigator',original);await rm(out,{force:true});}
});

const conclusion=()=>({objective:'Objetivo',results:['Uno'],pending:[],nextSteps:[],notesUsed:1,notesTotal:2});
/** Lectura de la ejecución más la llamada de IA; `reply` decide la respuesta del POST. */
function aiApi(reply=()=>Response.json({data:conclusion()}),project={documentId:'project-one'}) {
  const calls=[];
  const api=core.makeApi('local','synthetic-jwt',async (url,options)=>{
    calls.push({url,options});
    return options.method==='POST' ? reply(options) : Response.json({data:{...runFixture(),project}});
  });
  return {api,calls};
}

test('generateConclusion sends the run identifiers and writes nothing',async()=>{
  const {api,calls}=aiApi();
  assert.deepEqual(await api.generateConclusion('run-one'),conclusion());
  assert.deepEqual(calls.map(call=>call.options.method),['GET','POST']);
  assert.equal(new URL(calls[1].url).pathname,'/api/ai/exploratory-conclusion/generate');
  assert.equal(calls[1].options.headers.Authorization,'Bearer synthetic-jwt');
  assert.deepEqual(JSON.parse(calls[1].options.body),{data:{projectId:'project-one',testRunId:'run-one',language:'es'}});
});

test('generateConclusion rejects invalid identifiers before the AI call',async()=>{
  const invalid=aiApi();
  await assert.rejects(invalid.api.generateConclusion('../x'));assert.equal(invalid.calls.length,0);
  const orphan=aiApi(undefined,null);
  await assert.rejects(orphan.api.generateConclusion('run-one'));assert.equal(orphan.calls.length,1);
});

test('generateConclusion applies the contract limits',async()=>{
  const long='a'.repeat(500),many=Array.from({length:9},()=>long);
  const {api}=aiApi(()=>Response.json({data:{objective:long,results:many,pending:many,nextSteps:many,notesUsed:40,notesTotal:41}}));
  const value=await api.generateConclusion('run-one');
  assert.equal(value.objective.length,300);
  assert.deepEqual([value.results.length,value.pending.length,value.nextSteps.length],[5,4,4]);
  assert.equal(value.results[0].length,220);
});

test('generateConclusion rejects a malformed response',async()=>{
  for (const data of [null,[],'texto',{},{...conclusion(),objective:5},{...conclusion(),results:'no'},{...conclusion(),pending:[{}]},{...conclusion(),notesUsed:-1},{...conclusion(),notesUsed:3},{...conclusion(),objective:'',results:[]}]) {
    const {api}=aiApi(()=>Response.json({data}));
    await assert.rejects(api.generateConclusion('run-one'),e=>e instanceof core.AssistantError&&!e.uncertain,JSON.stringify(data));
  }
});

for (const [name,reply,check] of [
  ['400',()=>Response.json({error:{message:'No saved notes with text to generate the conclusions from.',details:{code:'EXPLORATORY_CONCLUSION_NO_NOTES'}}},{status:400}),e=>e.status===400&&e.code==='EXPLORATORY_CONCLUSION_NO_NOTES'&&e.detail==='No saved notes with text to generate the conclusions from.'],
  ['403',()=>Response.json({error:{message:'x',details:{code:'AI_LIMIT_REACHED'}}},{status:403}),e=>e.status===403&&e.code==='AI_LIMIT_REACHED'],
  ['network',()=>{throw new TypeError('fetch failed');},e=>e.kind==='network'],
]) {
  test(`generateConclusion ${name} failure leaves nothing pending`,async()=>{
    const {api}=aiApi(reply);
    await assert.rejects(api.generateConclusion('run-one'),e=>!e.uncertain&&check(e));
    await assert.rejects(api.generateConclusion('run-one'),e=>!e.uncertain);
    await assert.rejects(api.transitionRun('run-one','completed',99),e=>e.status===409&&!e.uncertain);
  });
}

test('generateConclusion waits up to 100 s without changing the other timeouts',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const signals=[];
  const api=core.makeApi('local','synthetic-jwt',(url,options)=>{
    if(options.method!=='POST') return Promise.resolve(Response.json({data:{...runFixture(),project:{documentId:'project-one'}}}));
    signals.push(options.signal);
    return new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(new Error('aborted'))));
  });
  const failure=assert.rejects(api.generateConclusion('run-one'),e=>e.kind==='timeout'&&!e.uncertain);
  while(!signals.length) await new Promise(resolve=>setImmediate(resolve));
  t.mock.timers.tick(99999);assert.equal(signals[0].aborted,false);
  t.mock.timers.tick(1);await failure;
});
