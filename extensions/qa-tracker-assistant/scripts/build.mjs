import {build} from 'esbuild';
import {mkdir,copyFile,cp,rm,writeFile} from 'node:fs/promises';
import {buildEditorStyles} from './editor-styles.mjs';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';
const dir=fileURLToPath(new URL('..',import.meta.url));
// Sin argumento construye en dist/. Con un argumento construye en esa carpeta (las pruebas usan una temporal propia
// para no competir entre sí por dist/).
const out=process.argv[2]?resolve(process.argv[2]):join(dir,'dist');
await rm(out,{recursive:true,force:true});await mkdir(out,{recursive:true});
// Deliberately never load dotenv. All runtime code, styles and dependencies are local.
await build({entryPoints:{panel:join(dir,'src/panel.tsx'),background:join(dir,'src/background.ts'),'mic-permission':join(dir,'src/mic-permission-page.ts')},bundle:true,outdir:out,format:'esm',platform:'browser',target:'chrome116',jsx:'automatic',minify:true,sourcemap:false,define:{'import.meta.env':'{}','process.env.NODE_ENV':'"production"'},legalComments:'none'});
// Utilidades de Tailwind del editor de capturas compartido, sin reset ni capas (ver scripts/editor-styles.mjs).
await writeFile(join(out,'annotate.css'),await buildEditorStyles());
// Iconos de la extensión (se regeneran con scripts/make-icons.mjs).
await cp(join(dir,'icons'),join(out,'icons'),{recursive:true});
await Promise.all(['manifest.json','panel.html','mic-permission.html','LEEME.txt'].map(name=>copyFile(join(dir,name),join(out,name))));
console.log('Built local MV3 extension: '+out);
