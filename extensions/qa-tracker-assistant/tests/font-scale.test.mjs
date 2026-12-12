import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
const dir=fileURLToPath(new URL('..',import.meta.url)).replaceAll('\\','/');
async function subject(){
 const result=await build({stdin:{contents:`export * from './src/font-scale';`,resolveDir:dir,loader:'ts'},bundle:true,platform:'browser',format:'esm',write:false});
 return import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
}
const fake=(value,{throws=false}={})=>({store:{},getItem(key){if(throws)throw Error('denegado');return key==='qa-assistant.font-scale'?value:null;},setItem(key,v){if(throws)throw Error('denegado');this.store[key]=v;}});

test('la lista de valores permitidos va de 80 % a 150 % y el defecto es 100 %',async()=>{
 const m=await subject();
 assert.deepEqual([...m.FONT_SCALES],[0.8,0.9,1,1.1,1.2,1.3,1.4,1.5]);
 assert.equal(m.DEFAULT_FONT_SCALE,1);
 assert.equal(m.FONT_SCALE_KEY,'qa-assistant.font-scale');
 assert.deepEqual(m.FONT_SCALES.map(m.fontScalePercent),[80,90,100,110,120,130,140,150]);
});

test('la lectura sanea: solo valen los valores de la lista',async()=>{
 const m=await subject();
 for(const [raw,expected] of [['1.3',1.3],['0.8',0.8],['1.5',1.5],['1',1],['1.30',1.3],[null,1],[undefined,1],['',1],['abc',1],['999',1],['1.234',1],['0.7',1],['1.6',1],['NaN',1],['-1',1],['1e0',1],[' ',1]]){
  assert.equal(m.readFontScale(fake(raw)),expected,JSON.stringify(raw));
 }
 assert.equal(m.readFontScale(null),1,'sin almacenamiento');
 assert.equal(m.readFontScale(fake('1.4',{throws:true})),1,'localStorage que lanza');
});

test('la escritura guarda solo el número y tolera un almacenamiento que lanza',async()=>{
 const m=await subject();
 const storage=fake(null);
 assert.equal(m.writeFontScale(1.2,storage),true);
 assert.deepEqual(storage.store,{'qa-assistant.font-scale':'1.2'});
 assert.equal(m.writeFontScale(1.2,fake(null,{throws:true})),false);
 assert.equal(m.writeFontScale(1.2,null),false);
});

test('los pasos suben y bajan con tope en los extremos',async()=>{
 const m=await subject();
 assert.equal(m.stepFontScale(1,1),1.1);
 assert.equal(m.stepFontScale(1,-1),0.9);
 assert.equal(m.stepFontScale(1.5,1),1.5);
 assert.equal(m.stepFontScale(0.8,-1),0.8);
 assert.equal(m.stepFontScale(1.4,1),1.5);
 assert.equal(m.stepFontScale(0.9,-1),0.8);
});
