import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
const dir=fileURLToPath(new URL('..',import.meta.url)).replaceAll('\\','/');
async function subject(){
 const result=await build({stdin:{contents:`export {explainError,isSessionExpired} from './src/errors';export {AssistantError} from './src/core';`,resolveDir:dir,loader:'ts'},bundle:true,platform:'browser',format:'esm',write:false,define:{'import.meta.env':'{}','process.env.NODE_ENV':'"production"'}});
 return import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
}
const http=(AssistantError,status)=>new AssistantError('detalle interno '+status,status);
const sessionExpired='Tu sesión de QA Tracker caducó. Inicia sesión otra vez en QA Tracker y vuelve a conectar.';

test('uat-open explica enlaces inválidos, vencidos y no encontrados',async()=>{
 const {explainError,AssistantError}=await subject();
 assert.equal(explainError(http(AssistantError,400),'uat-open'),'Ese enlace no es válido. Copia el enlace completo que te compartieron y pégalo de nuevo.');
 assert.equal(explainError(http(AssistantError,403),'uat-open'),'Este enlace venció o fue desactivado. Pide uno nuevo a la persona que te lo compartió.');
 for(const status of [404,410])assert.equal(explainError(http(AssistantError,status),'uat-open'),'No encontramos pruebas con ese enlace. Pide uno nuevo a la persona que te lo compartió.');
});

test('uat-save explica permisos y casos desasignados',async()=>{
 const {explainError,AssistantError}=await subject();
 assert.match(explainError(http(AssistantError,403),'uat-save'),/ya no permite cambios.*Tu texto sigue aquí\.$/);
 assert.match(explainError(http(AssistantError,404),'uat-save'),/ya no está asignada a tu enlace.*avisa a quien te lo compartió\.$/);
});

test('401 caduca la sesión solo en los ámbitos autenticados',async()=>{
 const {explainError,isSessionExpired,AssistantError}=await subject();
 for(const scope of ['connect','runs','run-open','note-save','state-change']){
  assert.equal(explainError(http(AssistantError,401),scope),sessionExpired);
  assert.equal(isSessionExpired(http(AssistantError,401),scope),true);
 }
 assert.equal(isSessionExpired(http(AssistantError,401),'uat-open'),false);
 assert.equal(isSessionExpired(http(AssistantError,403),'runs'),false);
 assert.notEqual(explainError(http(AssistantError,401),'uat-open'),sessionExpired);
});

test('permisos, ejecución inexistente y conflicto tienen texto propio',async()=>{
 const {explainError,AssistantError}=await subject();
 for(const scope of ['runs','run-open'])assert.match(explainError(http(AssistantError,403),scope),/no tiene permiso para ver estas ejecuciones/);
 for(const scope of ['note-save','state-change']){
  assert.match(explainError(http(AssistantError,403),scope),/^No se pudo guardar: tu usuario no tiene permiso de edición.*Tu nota sigue aquí\.$/);
  assert.match(explainError(http(AssistantError,409),scope),/Pulsa «Actualizar».*tu nota sigue aquí\.$/);
 }
 assert.equal(explainError(http(AssistantError,404),'run-open'),'Esa ejecución ya no existe. Elige otra de la lista.');
});

test('413, incierto, red, tiempo y 5xx se explican en cualquier ámbito',async()=>{
 const {explainError,AssistantError}=await subject();
 for(const scope of ['uat-save','note-save','runs']){
  assert.equal(explainError(http(AssistantError,413),scope),'La nota pesa demasiado. Quita alguna captura y vuelve a guardar.');
  assert.match(explainError(new AssistantError('x',undefined,true),scope),/No pudimos confirmar si se guardó\. Pulsa «Comprobar guardado»/);
  assert.match(explainError(new AssistantError('x',undefined,false,'network'),scope),/No hay conexión con QA Tracker.*Lo que escribiste sigue aquí\.$/);
  assert.equal(explainError(new AssistantError('x',undefined,false,'timeout'),scope),'QA Tracker tardó demasiado en responder. Inténtalo de nuevo en un momento.');
  for(const status of [500,502,503])assert.equal(explainError(http(AssistantError,status),scope),'QA Tracker tuvo un problema al responder. Inténtalo de nuevo en unos minutos.');
 }
});

test('los errores de validación propios pasan tal cual y lo demás es genérico',async()=>{
 const {explainError,AssistantError}=await subject();
 assert.equal(explainError(new AssistantError('Escribe una nota o adjunta una imagen.'),'note-save'),'Escribe una nota o adjunta una imagen.');
 assert.equal(explainError(new Error('boom'),'note-save'),'Algo salió mal. Inténtalo de nuevo.');
 assert.equal(explainError(undefined,'runs'),'Algo salió mal. Inténtalo de nuevo.');
 assert.equal(explainError(http(AssistantError,418),'runs'),'Algo salió mal. Inténtalo de nuevo.');
 // connect y capture ya traen mensajes en español llano
 assert.equal(explainError(new Error('La captura está vacía. Vuelve a intentarlo.'),'capture'),'La captura está vacía. Vuelve a intentarlo.');
 assert.match(explainError(new Error('No encontramos tu sesión en esa pestaña.'),'connect'),/^No encontramos tu sesión/);
});

test('ningún texto explicado muestra detalles técnicos',async()=>{
 const {explainError,AssistantError}=await subject();
 const scopes=['uat-open','uat-save','uat-complete','connect','runs','run-open','note-save','state-change'];
 const errors=[400,401,403,404,409,410,413,500,503].map(status=>http(AssistantError,status));
 errors.push(new AssistantError('x',undefined,true),new AssistantError('x',undefined,false,'network'),new AssistantError('x',undefined,false,'timeout'),new Error('fetch failed http://localhost:1338/api/test-runs'));
 for(const scope of scopes)for(const error of errors){
  const text=explainError(error,scope);
  assert.doesNotMatch(text,/https?:|localhost|\bAPI\b|revisión|destino|detalle interno|\b[45]\d\d\b|TypeError|fetch/i,`${scope}: ${text}`);
 }
});

test('AssistantError calcula su kind',async()=>{
 const {AssistantError}=await subject();
 assert.equal(new AssistantError('a').kind,'validation');
 assert.equal(new AssistantError('a',404).kind,'http');
 assert.equal(new AssistantError('a',undefined,false,'network').kind,'network');
 assert.equal(new AssistantError('a',undefined,true).kind,'validation');
});

test('uat-complete explica pruebas sin resultado, enlace cerrado, no encontrado, red, tiempo e incierto',async()=>{
 const {explainError,AssistantError}=await subject();
 assert.equal(explainError(http(AssistantError,400),'uat-complete'),'Todavía hay pruebas sin resultado guardado. Regístralas y vuelve a intentarlo.');
 assert.equal(explainError(http(AssistantError,403),'uat-complete'),'Este enlace ya está cerrado o venció. Pulsa «Actualizar» para ver su estado.');
 for(const status of [404,410])assert.equal(explainError(http(AssistantError,status),'uat-complete'),explainError(http(AssistantError,404),'uat-open'));
 assert.equal(explainError(new AssistantError('x',undefined,false,'network'),'uat-complete'),explainError(new AssistantError('x',undefined,false,'network'),'uat-save'));
 assert.equal(explainError(new AssistantError('x',undefined,false,'timeout'),'uat-complete'),'QA Tracker tardó demasiado en responder. Inténtalo de nuevo en un momento.');
 assert.equal(explainError(new AssistantError('x',undefined,true),'uat-complete'),'No pudimos confirmar si la evaluación quedó finalizada. Pulsa «Actualizar» para comprobarlo antes de volver a intentarlo.');
 assert.match(explainError(http(AssistantError,500),'uat-complete'),/tuvo un problema al responder/);
});
