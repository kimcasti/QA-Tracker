import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
const file=fileURLToPath(new URL('../src/format.ts',import.meta.url));
async function subject(){
 const result=await build({entryPoints:[file],bundle:true,platform:'node',format:'esm',write:false});
 return import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
}
const now=new Date(2026,11,11,15,30);

test('hora y fecha corta en español, con año solo si no es el actual',async()=>{
 const {formatTime,formatShortDate,formatNoteStamp}=await subject();
 assert.equal(formatTime(new Date(2026,11,11,9,5)),'09:05');
 assert.equal(formatShortDate(new Date(2026,0,5),now),'5 ene');
 assert.equal(formatShortDate(new Date(2025,11,31),now),'31 dic 2025');
 assert.equal(formatNoteStamp(new Date(2026,11,11,8,7),now),'08:07');
 assert.equal(formatNoteStamp(new Date(2026,11,10,23,59),now),'10 dic');
 assert.equal(formatTime('no es una fecha'),'');
 assert.equal(formatShortDate(undefined,now),'');
 assert.equal(formatNoteStamp(null,now),'');
});

test('extracto recorta a 80 caracteres y colapsa espacios',async()=>{
 const {excerpt}=await subject();
 assert.equal(excerpt('  hola \n   mundo  '),'hola mundo');
 const long=excerpt('a'.repeat(200),80);
 assert.equal(long.length,80);
 assert.ok(long.endsWith('…'));
 assert.equal(excerpt('a'.repeat(80),80),'a'.repeat(80));
 assert.equal(excerpt(undefined),'');
});

test('búsqueda sin mayúsculas ni tildes',async()=>{
 const {normalizeSearch}=await subject();
 assert.equal(normalizeSearch(' Exploración Ñandú '),'exploracion nandu');
 assert.equal(normalizeSearch(undefined),'');
});

test('estado de una ejecución: finalizada, en pausa, en curso o sin iniciar',async()=>{
 const {runPhase,runPhaseLabel,runNoteCount}=await subject();
 const notes=[{id:'n'}];
 assert.equal(runPhase({status:'final'}),'completed');
 assert.equal(runPhase({status:'completed'}),'completed');
 assert.equal(runPhase({status:'in_progress',exploratoryNotebook:{state:'completed',notes}}),'completed');
 assert.equal(runPhase({status:'in_progress',exploratoryNotebook:{state:'paused',notes}}),'paused');
 assert.equal(runPhase({status:'in_progress',exploratoryNotebook:{state:'active',notes}}),'active');
 assert.equal(runPhase({status:'in_progress',exploratoryNotebook:{state:'active',notes:[]}}),'idle');
 assert.equal(runPhase({status:'in_progress',exploratoryNotebook:null}),'idle');
 assert.equal(runPhase({status:'in_progress',notebook:{state:'active',notes}}),'active');
 assert.equal(runNoteCount({exploratoryNotebook:{notes}}),1);
 assert.deepEqual(['completed','paused','active','idle'].map(runPhaseLabel),['Finalizada','En pausa','En curso','Sin iniciar']);
});

test('línea de resumen de una ejecución',async()=>{
 const {runSummaryLine}=await subject();
 const run={status:'in_progress',updatedAt:new Date(2026,11,5,10,0).toISOString(),project:{name:'Enfermedades Raras',key:'ER'},exploratoryNotebook:{state:'active',notes:[{},{},{}]}};
 assert.equal(runSummaryLine(run,now),'Enfermedades Raras · En curso · 3 notas · Actualizada 5 dic');
 assert.equal(runSummaryLine({...run,exploratoryNotebook:{state:'active',notes:[{}]}},now),'Enfermedades Raras · En curso · 1 nota · Actualizada 5 dic');
 assert.equal(runSummaryLine({status:'in_progress'},now),'Sin proyecto · Sin iniciar · 0 notas');
});

test('progreso UAT cuenta los casos con resultado',async()=>{
 const {countWithResult}=await subject();
 assert.equal(countWithResult([{result:'passed'},{result:'not_executed'},{},{result:'blocked'}]),2);
});

test('ambiente planificado: orden fijo, solo lo que existe y etiquetas legibles',async()=>{
 const {plannedEnvironment}=await subject();
 assert.deepEqual(plannedEnvironment({environment:'test',buildVersion:'v1.2.3',browser:'chrome',browserVersion:'122',deviceType:'desktop',operatingSystem:'windows',osVersion:'11',resolution:'1920x1080'}),
  ['Chrome 122','Escritorio','Windows 11']);
 assert.deepEqual(plannedEnvironment({environment:'production',browser:'safari',deviceType:'mobile',operatingSystem:'ios'}),['Safari','Móvil','iOS']);
 assert.deepEqual(plannedEnvironment({deviceType:'tablet',operatingSystem:'macos',environment:'local',browser:'edge',osVersion:'14'}),['Edge','Tablet','macOS 14']);
 assert.deepEqual(plannedEnvironment({browser:'firefox',operatingSystem:'linux',deviceType:'desktop'}),['Firefox','Escritorio','Linux']);
 assert.deepEqual(plannedEnvironment({operatingSystem:'android'}),['Android']);
 assert.deepEqual(plannedEnvironment({resolution:'1920x1080',environment:'test',buildVersion:'v1'}),[]);
});

test('ambiente planificado: vacío, nulo, ausente o de otro tipo no produce línea',async()=>{
 const {plannedEnvironment}=await subject();
 assert.deepEqual(plannedEnvironment(undefined),[]);
 assert.deepEqual(plannedEnvironment(null),[]);
 assert.deepEqual(plannedEnvironment({}),[]);
 assert.deepEqual(plannedEnvironment({browser:null,browserVersion:'',resolution:'   ',environment:undefined,buildVersion:{},deviceType:[],osVersion:false}),[]);
 assert.deepEqual(plannedEnvironment('texto'),[]);
});

test('ambiente planificado: no duplica el nombre, deja valores desconocidos tal cual y los acota como texto plano',async()=>{
 const {plannedEnvironment}=await subject();
 assert.deepEqual(plannedEnvironment({browser:'chrome',browserVersion:'Chrome 122'}),['Chrome 122']);
 assert.deepEqual(plannedEnvironment({operatingSystem:'windows',osVersion:'windows 11 Pro'}),['windows 11 Pro']);
 assert.deepEqual(plannedEnvironment({buildVersion:'Build 7',environment:'production',resolution:'1x1'}),[]);
 assert.deepEqual(plannedEnvironment({browser:'brave',deviceType:'smartwatch',environment:'staging',operatingSystem:'plan9'}),['brave','smartwatch','plan9']);
 // Claves heredadas del prototipo no son valores conocidos.
 assert.deepEqual(plannedEnvironment({browser:'constructor',deviceType:'__proto__'}),['constructor','__proto__']);
 assert.deepEqual(plannedEnvironment({browser:'<img src=x onerror=alert(1)>',resolution:'<b>1x1</b>'}),['<img src=x onerror=alert(1)>']);
 const long=plannedEnvironment({browser:'9'.repeat(500)});
 assert.equal(long.length,1);assert.ok(long[0].length<=60,'longitud acotada: '+long[0].length);assert.ok(long[0].endsWith('…'));
 assert.deepEqual(plannedEnvironment({deviceType:'desk\u0000top\nx'}),['desk top x']);
 assert.deepEqual(plannedEnvironment({browser:'chrome',browserVersion:122}),['Chrome 122']);
});
