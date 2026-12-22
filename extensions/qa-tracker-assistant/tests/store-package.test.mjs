import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,rmSync,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,relative} from 'node:path';
import {execFileSync} from 'node:child_process';
import {crc32,inflateRawSync} from 'node:zlib';
const dir=fileURLToPath(new URL('..',import.meta.url));
// Carpetas temporales propias: no compite con dist/ ni con dist-store/.
const scratch=join(process.env.LOCALAPPDATA,'hermes/cache/scratch');mkdirSync(scratch,{recursive:true});
const root=mkdtempSync(join(scratch,'qa-store-'));
const normal=join(root,'normal');const store=join(root,'store');const storeFlagFirst=join(root,'store-flag-first');const zipPath=join(root,'paquete.zip');
after(()=>rmSync(root,{recursive:true,force:true}));
const files=folder=>readdirSync(folder,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?files(join(folder,entry.name)):[join(folder,entry.name)]);
const manifest=folder=>JSON.parse(readFileSync(join(folder,'manifest.json'),'utf8'));

// Lector ZIP mínimo e independiente del escritor: EOCD -> directorio central -> cabeceras locales -> inflate -> CRC.
function readZip(buffer){
 let eocd=-1;for(let i=buffer.length-22;i>=0;i--)if(buffer.readUInt32LE(i)===0x06054b50){eocd=i;break;}
 assert.ok(eocd>=0,'EOCD no encontrado');
 const count=buffer.readUInt16LE(eocd+10);assert.equal(buffer.readUInt16LE(eocd+8),count);
 const size=buffer.readUInt32LE(eocd+12);let at=buffer.readUInt32LE(eocd+16);
 assert.equal(at+size,eocd,'el directorio central debe terminar donde empieza el EOCD');
 const out=new Map();
 for(let n=0;n<count;n++){
  assert.equal(buffer.readUInt32LE(at),0x02014b50);
  const method=buffer.readUInt16LE(at+10),crc=buffer.readUInt32LE(at+16),csize=buffer.readUInt32LE(at+20),usize=buffer.readUInt32LE(at+24);
  const nameLen=buffer.readUInt16LE(at+28),extraLen=buffer.readUInt16LE(at+30),commentLen=buffer.readUInt16LE(at+32),local=buffer.readUInt32LE(at+42);
  const name=buffer.subarray(at+46,at+46+nameLen).toString('utf8');
  assert.equal(buffer.readUInt32LE(local),0x04034b50);
  const localName=buffer.readUInt16LE(local+26),localExtra=buffer.readUInt16LE(local+28);
  assert.equal(buffer.subarray(local+30,local+30+localName).toString('utf8'),name,'nombre local = nombre central');
  const start=local+30+localName+localExtra;const body=buffer.subarray(start,start+csize);
  assert.ok(method===0||method===8,'método '+method);
  const data=method===8?inflateRawSync(body):Buffer.from(body);
  assert.equal(data.length,usize,name+' tamaño');assert.equal(crc32(data),crc,name+' CRC');
  assert.ok(!out.has(name),'entrada duplicada '+name);out.set(name,data);
  at+=46+nameLen+extraLen+commentLen;
 }
 assert.equal(at,eocd);
 return out;
}

test('el build de tienda quita los accesos http:// del manifiesto y deja lo demás igual',()=>{
 execFileSync(process.execPath,[join(dir,'scripts/build.mjs'),normal],{stdio:'pipe'});
 execFileSync(process.execPath,[join(dir,'scripts/build.mjs'),'--store',store],{stdio:'pipe'});
 execFileSync(process.execPath,[join(dir,'scripts/build.mjs'),storeFlagFirst,'--store'],{stdio:'pipe'});
 assert.deepEqual(files(storeFlagFirst).map(f=>relative(storeFlagFirst,f)),files(store).map(f=>relative(store,f)),'la bandera funciona en cualquier posición');
 const source=JSON.parse(readFileSync(join(dir,'manifest.json'),'utf8'));
 const m=manifest(store);
 assert.deepEqual(m.host_permissions,['https://qa-tracker-client.sandbox.digheontech.com/*','https://www.qa-tracker.online/*']);
 assert.deepEqual(m.optional_host_permissions,source.optional_host_permissions);
 assert.deepEqual(m.permissions,source.permissions);
 assert.equal(m.content_security_policy.extension_pages,"script-src 'self'; object-src 'none'; base-uri 'none'; frame-src 'none'; img-src 'self' data: blob: https://res.cloudinary.com/dpzwma6ep/; connect-src https://qa-tracker-api.sandbox.digheontech.com https://api-production-cd96.up.railway.app;");
 const {host_permissions:_h,content_security_policy:_c,...restStore}=m;const {host_permissions:_h2,content_security_policy:_c2,...restSource}=source;
 assert.deepEqual(restStore,restSource,'el resto del manifiesto no cambia');
 // El build normal no cambia: manifiesto idéntico byte a byte al fuente.
 assert.equal(readFileSync(join(normal,'manifest.json'),'utf8'),readFileSync(join(dir,'manifest.json'),'utf8'));
 // Mismos archivos en ambas variantes.
 assert.deepEqual(files(store).map(f=>relative(store,f)).sort(),files(normal).map(f=>relative(normal,f)).sort());
});

test('panel.js de tienda no lleva los perfiles locales y el del build normal sí (lo decide la bandera)',()=>{
 const storeJs=readFileSync(join(store,'panel.js'),'utf8');const normalJs=readFileSync(join(normal,'panel.js'),'utf8');
 for(const local of ['localhost:3002','localhost:3000','localhost:1338','localhost:1337','127.0.0.1:3002'])assert.ok(!storeJs.includes(local),'la tienda no debe contener '+local);
 assert.ok(storeJs.includes('www.qa-tracker.online'));assert.ok(storeJs.includes('qa-tracker-client.sandbox.digheontech.com'));
 assert.ok(normalJs.includes('localhost:3002'));
});

test('el ZIP de tienda lleva exactamente los archivos de la carpeta de tienda, con rutas seguras',()=>{
 const output=execFileSync(process.execPath,[join(dir,'scripts/package-store.mjs'),join(root,'package-build'),zipPath],{stdio:'pipe'}).toString('utf8');
 assert.ok(output.includes(zipPath));assert.ok(output.includes(String(statSync(zipPath).size)));assert.ok(output.includes('manifest.json'));
 const entries=readZip(readFileSync(zipPath));
 const packageBuild=join(root,'package-build');
 const expected=new Map(files(packageBuild).map(f=>[relative(packageBuild,f).split('\\').join('/'),readFileSync(f)]));
 assert.deepEqual([...entries.keys()],[...entries.keys()].sort(),'orden determinista');
 assert.deepEqual([...entries.keys()].sort(),[...expected.keys()].sort());
 for(const [name,data] of expected)assert.ok(entries.get(name).equals(data),name+' idéntico');
 assert.ok(entries.has('manifest.json'),'manifest.json en la raíz');
 assert.ok(entries.get('manifest.json').equals(readFileSync(join(store,'manifest.json'))),'el manifiesto empaquetado es el de tienda');
 for(const name of entries.keys()){
  assert.ok(!name.includes('\\'),name);assert.ok(!name.startsWith('/'),name);assert.ok(!name.startsWith('./'),name);assert.ok(!name.includes('..'),name);assert.ok(!name.endsWith('/'),name+' es un directorio');
  assert.ok(!/\.(map|ts|tsx)$/.test(name),name);assert.ok(!/(^|\/)(tests|node_modules)\//.test(name),name);
 }
 // Reproducible: un segundo empaquetado produce los mismos bytes.
 const again=join(root,'otra.zip');execFileSync(process.execPath,[join(dir,'scripts/package-store.mjs'),join(root,'package-build'),again],{stdio:'pipe'});
 assert.ok(readFileSync(again).equals(readFileSync(zipPath)));
});

test('el build rechaza banderas desconocidas y varias carpetas antes de borrar o crear nada',()=>{
 const typo=join(root,'carpeta-typo');const second=join(root,'segunda');
 for(const args of [['--stroe',typo],[typo,'--stroe'],[typo,second]]){
  assert.throws(()=>execFileSync(process.execPath,[join(dir,'scripts/build.mjs'),...args],{stdio:'pipe'}),/Bandera desconocida|una carpeta de salida/);
 }
 assert.ok(!existsSync(typo),'no debe crearse la carpeta');assert.ok(!existsSync(second),'no debe crearse la segunda carpeta');
 assert.ok(existsSync(store),'una carpeta previa ajena no se toca');
});
