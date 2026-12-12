import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
const dir=fileURLToPath(new URL('..',import.meta.url)).replaceAll('\\','/');
async function subject(){
 const result=await build({stdin:{contents:`export * from './src/session-store';`,resolveDir:dir,loader:'ts'},bundle:true,platform:'browser',format:'esm',write:false,define:{'import.meta.env':'{}','process.env.NODE_ENV':'"production"'}});
 return import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
}
/** Copia profunda con las claves ordenadas alfabéticamente en todos los niveles, como las devuelve Chrome. */
function sortKeysDeep(value){
 if(Array.isArray(value))return value.map(sortKeysDeep);
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(key=>[key,sortKeysDeep(value[key])]));
 return value;
}
function fakeBrowser(initial={},{failSet=false,sortKeys=false}={}){
 const copy=value=>sortKeys?sortKeysDeep(structuredClone(value)):structuredClone(value);
 const store={...initial};const calls=[];
 return {store,calls,storage:{
  local:{get:()=>{throw Error('storage.local prohibido')},set:()=>{throw Error('storage.local prohibido')}},
  sync:{get:()=>{throw Error('storage.sync prohibido')},set:()=>{throw Error('storage.sync prohibido')}},
  session:{
   setAccessLevel:async value=>{calls.push(['access',value]);},
   get:async key=>({[key]:copy(store[key])}),
   set:async values=>{calls.push(['set',Object.keys(values)]);if(failSet)throw Error('QUOTA_BYTES quota exceeded');Object.assign(store,structuredClone(values));},
   remove:async key=>{calls.push(['remove',key]);delete store[key];},
  }}};
}

test('la conexión se valida y se puede borrar',async()=>{
 const {readConnection,clearConnection}=await subject();
 const good=fakeBrowser({connection:{profileId:'local',jwt:'jwt-de-prueba'}});
 assert.deepEqual(await readConnection(good),{profileId:'local',jwt:'jwt-de-prueba'});
 for(const bad of [undefined,'texto',{profileId:'otro',jwt:'x'},{profileId:'local'},{profileId:'local',jwt:''},{profileId:'local',jwt:7}]){
  assert.equal(await readConnection(fakeBrowser({connection:bad})),undefined);
 }
 assert.equal(await clearConnection(good),true);
 assert.equal('connection' in good.store,false);
 const broken=fakeBrowser();broken.storage.session.remove=async()=>{throw Error('fallo')};
 assert.equal(await clearConnection(broken),false);
});

test('el último contexto se guarda y se lee validado',async()=>{
 const {readLast,writeLast,clearLast}=await subject();
 const browser=fakeBrowser();
 assert.equal(await readLast(browser),undefined);
 const value={v:1,mode:'uat',profileId:'web-production',uatUrl:'https://qa-tracker.online/uat/abc',caseId:'case-1'};
 assert.equal(await writeLast(value,browser),true);
 assert.deepEqual(await readLast(browser),value);
 await writeLast({v:1,mode:'explorer',profileId:'local',runId:'run-1'},browser);
 assert.deepEqual(await readLast(browser),{v:1,mode:'explorer',profileId:'local',runId:'run-1'});
 for(const bad of [{v:2,mode:'uat',profileId:'local'},{v:1,mode:'otro',profileId:'local'},{v:1,mode:'uat',profileId:'inexistente'},'texto'])assert.equal(await readLast(fakeBrowser({assistantLast:bad})),undefined);
 await clearLast(browser);
 assert.equal(await readLast(browser),undefined);
});

test('los borradores se guardan, se releen y se borran',async()=>{
 const {readDraft,writeDraft,removeDraft,draftKey}=await subject();
 const browser=fakeBrowser();
 const key=draftKey.explorer('local','run-1');
 assert.equal(key,'explorer|local|run-1');
 assert.equal(draftKey.uat('local','tok','case-1'),'uat|local|tok|case-1');
 assert.equal(await readDraft(key,browser),undefined);
 assert.equal(await writeDraft(key,{note:'hola'},browser),true);
 const entry=await readDraft(key,browser);
 assert.equal(entry.v,1);
 assert.equal(typeof entry.savedAt,'number');
 assert.deepEqual(entry.payload,{note:'hola'});
 await removeDraft(key,browser);
 assert.equal(await readDraft(key,browser),undefined);
 assert.deepEqual(browser.calls.filter(call=>call[0]==='access').length>0,true,'fija TRUSTED_CONTEXTS');
});

test('máximo 6 borradores: al superar se elimina el más antiguo',async()=>{
 const {readDraft,writeDraft}=await subject();
 const browser=fakeBrowser();
 for(let index=1;index<=6;index++)assert.equal(await writeDraft('k'+index,{index},browser),true);
 await writeDraft('k1',{index:'1-actualizado'},browser); // reescribirlo lo vuelve el más reciente
 assert.equal(await writeDraft('k7',{index:7},browser),true);
 assert.equal(await readDraft('k2',browser),undefined,'k2 era el más antiguo');
 for(const key of ['k1','k3','k4','k5','k6','k7'])assert.ok(await readDraft(key,browser),key);
 assert.equal(Object.keys(browser.store.assistantDrafts).length,6);
 assert.deepEqual((await readDraft('k1',browser)).payload,{index:'1-actualizado'});
});

test('writeDraft devuelve false si falla el almacenamiento o no se puede confirmar',async()=>{
 const {writeDraft}=await subject();
 assert.equal(await writeDraft('k',{a:1},fakeBrowser({},{failSet:true})),false);
 const forgetful=fakeBrowser();
 forgetful.storage.session.set=async()=>{}; // dice que guardó, pero no guarda
 assert.equal(await writeDraft('k',{a:1},forgetful),false);
});

test('borra la clave antigua assistantDraft y nunca usa storage.local ni sync',async()=>{
 const {readDraft,writeDraft}=await subject();
 const browser=fakeBrowser({assistantDraft:{version:1,draft:'viejo'}});
 await readDraft('k',browser);
 assert.equal('assistantDraft' in browser.store,false);
 const second=fakeBrowser({assistantDraft:{version:1}});
 await writeDraft('k',{a:1},second);
 assert.equal('assistantDraft' in second.store,false);
});

test('escrituras seguidas no se pisan entre sí',async()=>{
 const {readDraft,writeDraft}=await subject();
 const browser=fakeBrowser();
 await Promise.all([writeDraft('a',1,browser),writeDraft('b',2,browser),writeDraft('c',3,browser)]);
 for(const [key,value] of [['a',1],['b',2],['c',3]])assert.equal((await readDraft(key,browser)).payload,value);
});

// Chrome devuelve los objetos con las claves en otro orden (ordenadas alfabéticamente).
test('writeDraft devuelve true aunque el almacenamiento devuelva las claves reordenadas', async () => {
  const {readDraft, writeDraft} = await subject();
  const browser = fakeBrowser({}, {sortKeys: true});
  const payload = {note: {title: 'z', id: 'n1', contentHtml: '<p>hola</p>', createdAt: 'c', nested: {zeta: 1, alfa: [{y: 2, b: 1}]}}};
  assert.equal(await writeDraft('k', payload, browser), true);
  const stored = await readDraft('k', browser);
  assert.deepEqual(Object.keys(stored), ['payload', 'savedAt', 'v'], 'el almacenamiento simulado reordena las claves');
  assert.deepEqual(stored.payload, payload);
  assert.equal(await writeDraft('k2', {orden: 'otro', a: undefined}, browser), true, 'las propiedades undefined no cuentan como diferencia');
});

test('con claves reordenadas, writeDraft sigue devolviendo false si set lanza o si lo releído difiere de verdad', async () => {
  const {writeDraft} = await subject();
  assert.equal(await writeDraft('k', {a: 1}, fakeBrowser({}, {failSet: true, sortKeys: true})), false);

  const altering = fakeBrowser({}, {sortKeys: true});
  const realSet = altering.storage.session.set;
  altering.storage.session.set = async values => {
    const tampered = structuredClone(values);
    tampered.assistantDrafts.k.payload.a = 'otro valor';
    await realSet(tampered);
  };
  assert.equal(await writeDraft('k', {a: 1}, altering), false, 'el payload releído cambió de verdad');

  const dropping = fakeBrowser({}, {sortKeys: true});
  const originalSet = dropping.storage.session.set;
  dropping.storage.session.set = async values => {
    const trimmed = structuredClone(values);
    delete trimmed.assistantDrafts.k.payload.nested;
    await originalSet(trimmed);
  };
  assert.equal(await writeDraft('k', {a: 1, nested: {b: 2}}, dropping), false, 'falta una propiedad en lo releído');
});
