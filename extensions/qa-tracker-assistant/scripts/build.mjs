import {build} from 'esbuild';
import {mkdir,copyFile,cp,rm,writeFile,readFile} from 'node:fs/promises';
import {buildEditorStyles} from './editor-styles.mjs';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';
const dir=fileURLToPath(new URL('..',import.meta.url));
// Sin argumento construye en dist/. Con un argumento construye en esa carpeta (las pruebas usan una temporal propia
// para no competir entre sí por dist/). La bandera --store (en cualquier posición) construye la variante de tienda:
// sin perfiles locales ni permisos http://, por defecto en dist-store/.
const args=process.argv.slice(2);
const unknown=args.find(arg=>arg.startsWith('--')&&arg!=='--store');
if(unknown){console.error('Bandera desconocida: '+unknown+'. Solo se admite --store.');process.exit(1);}
const folders=args.filter(arg=>arg!=='--store');
if(folders.length>1){console.error('Solo se admite una carpeta de salida; recibí: '+folders.join(', ')+'.');process.exit(1);}
const store=args.includes('--store');
const folder=folders[0];
const out=folder?resolve(folder):join(dir,store?'dist-store':'dist');
// Variante de tienda: quita todo lo http:// del manifiesto y falla si queda algo local.
function storeManifest(source){
 const m=JSON.parse(source);
 m.host_permissions=m.host_permissions.filter(host=>!host.startsWith('http://'));
 m.content_security_policy.extension_pages=m.content_security_policy.extension_pages.replace(/(connect-src)([^;]*)/,(_all,name,sources)=>name+sources.split(/\s+/).filter(item=>item&&!item.startsWith('http://')).map(item=>' '+item).join(''));
 const text=JSON.stringify(m,null,2)+'\n';
 const leftover=['localhost','127.0.0.1','http://'].find(needle=>text.includes(needle));
 if(leftover)throw new Error('El manifiesto de tienda no debe contener "'+leftover+'".');
 return text;
}
await rm(out,{recursive:true,force:true});await mkdir(out,{recursive:true});
// Deliberately never load dotenv. All runtime code, styles and dependencies are local.
await build({entryPoints:{panel:join(dir,'src/panel.tsx'),background:join(dir,'src/background.ts'),'mic-permission':join(dir,'src/mic-permission-page.ts')},bundle:true,outdir:out,format:'esm',platform:'browser',target:'chrome116',jsx:'automatic',minify:true,sourcemap:false,define:{'import.meta.env':'{}','process.env.NODE_ENV':'"production"',__QA_STORE_BUILD__:store?'true':'false'},legalComments:'none'});
// Utilidades de Tailwind del editor de capturas compartido, sin reset ni capas (ver scripts/editor-styles.mjs).
await writeFile(join(out,'annotate.css'),await buildEditorStyles());
// Iconos de la extensión (se regeneran con scripts/make-icons.mjs).
await cp(join(dir,'icons'),join(out,'icons'),{recursive:true});
await Promise.all(['panel.html','mic-permission.html','LEEME.txt',...(store?[]:['manifest.json'])].map(name=>copyFile(join(dir,name),join(out,name))));
if(store)await writeFile(join(out,'manifest.json'),storeManifest(await readFile(join(dir,'manifest.json'),'utf8')));
console.log((store?'Built store MV3 extension: ':'Built local MV3 extension: ')+out);
