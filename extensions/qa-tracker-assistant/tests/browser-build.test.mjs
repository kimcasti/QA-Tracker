import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const dir=fileURLToPath(new URL('..',import.meta.url));
// Cada archivo de pruebas construye en su propia carpeta temporal: así no compite con otros por dist/.
const scratch=join(process.env.LOCALAPPDATA,'hermes/cache/scratch');mkdirSync(scratch,{recursive:true});
const out=mkdtempSync(join(scratch,'qa-build-'));
after(()=>rmSync(out,{recursive:true,force:true}));
test('build creates a local-only loadable MV3 panel with optional approved hosts and no remote code',()=>{
 assert.ok(existsSync(join(dir,'manifest.json')),'Manifest implementation must exist');
 execFileSync(process.execPath,[join(dir,'scripts/build.mjs'),out],{stdio:'pipe'});
 const m=JSON.parse(readFileSync(join(out,'manifest.json'),'utf8'));
 assert.equal(m.manifest_version,3);assert.equal(m.minimum_chrome_version,'116');
 assert.deepEqual(m.permissions,['activeTab','scripting','storage','sidePanel']);
 assert.deepEqual(m.host_permissions,['http://localhost/*','http://127.0.0.1/*','https://qa-tracker-client.sandbox.digheontech.com/*','https://www.qa-tracker.online/*']);
 assert.deepEqual(m.optional_host_permissions,['https://qa-tracker-api.sandbox.digheontech.com/*','https://api-production-cd96.up.railway.app/*']);
 assert.equal(m.side_panel.default_path,'panel.html');assert.deepEqual(m.background,{service_worker:'background.js',type:'module'});
 assert.ok(!m.content_security_policy.extension_pages.includes('unsafe-eval'));assert.ok(!m.content_security_policy.extension_pages.includes('unsafe-inline'));
 for(const f of ['panel.html','panel.js','panel.css','annotate.css','background.js','LEEME.txt','mic-permission.html','mic-permission.js','mic-permission.css'])assert.ok(existsSync(join(out,f)),f);
 assert.equal(m.version,'0.2.0');
 assert.match(readFileSync(join(out,'LEEME.txt'),'utf8'),/Modo de desarrollador/);
 const html=readFileSync(join(out,'panel.html'),'utf8');assert.match(html,/src="panel.js"/);assert.match(html,/<link rel="stylesheet" href="annotate.css">/);assert.match(html,/<link rel="stylesheet" href="panel.css">/);assert.ok(!/https?:/.test(html));
});

test('the manifest declares the QA Tracker icons and the build ships four valid PNGs with the declared sizes',()=>{
 // The output folder was built by the first test in this file.
 const m=JSON.parse(readFileSync(join(out,'manifest.json'),'utf8'));
 const files={16:'icons/icon-16.png',32:'icons/icon-32.png',48:'icons/icon-48.png',128:'icons/icon-128.png'};
 assert.deepEqual(m.icons,files);
 assert.deepEqual(m.action.default_icon,{16:files[16],32:files[32]});
 assert.equal(m.action.default_title,'Abrir QA Tracker Assistant');
 for(const [size,file] of Object.entries(files)){
  assert.ok(existsSync(join(out,file)),file+' must exist in the build');
  const png=readFileSync(join(out,file));
  assert.deepEqual([...png.subarray(0,8)],[0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a],file+' must be a PNG');
  assert.equal(png.subarray(12,16).toString('latin1'),'IHDR',file+' starts with IHDR');
  assert.equal(png.readUInt32BE(16),Number(size),file+' width');assert.equal(png.readUInt32BE(20),Number(size),file+' height');
  assert.equal(png.subarray(png.length-8,png.length-4).toString('latin1'),'IEND',file+' is complete');
  assert.ok(png.length>300,file+' is not an empty image');
 }
});

test('the extension-page CSP is exactly the expected policy and img-src only opens the Cloudinary account prefix',()=>{
 // The output folder was built by the previous test in this file.
 const csp=JSON.parse(readFileSync(join(out,'manifest.json'),'utf8')).content_security_policy.extension_pages;
 assert.equal(csp,"script-src 'self'; object-src 'none'; base-uri 'none'; frame-src 'none'; img-src 'self' data: blob: https://res.cloudinary.com/dpzwma6ep/; connect-src http://localhost:1338 http://localhost:1337 http://127.0.0.1:1338 https://qa-tracker-api.sandbox.digheontech.com https://api-production-cd96.up.railway.app;");
 const img=csp.split(';').map(d=>d.trim()).find(d=>d.startsWith('img-src '));
 const sources=img.split(/\s+/).slice(1);
 assert.ok(!img.includes('*'));
 assert.ok(!sources.includes('http:')&&!sources.includes('https:'),'no bare scheme sources');
 assert.deepEqual(sources.filter(x=>/^https?:/.test(x)),['https://res.cloudinary.com/dpzwma6ep/']);
});

test('the editor stylesheet only has scoped utilities: no reset, no layers, no global selectors',()=>{
 const css=readFileSync(join(out,'annotate.css'),'utf8');
 assert.ok(css.length>1000&&css.length<40000,'a small stylesheet with only the utilities the editor uses');
 assert.ok(css.includes('.qa-capture-editor'));
 assert.ok(!/@layer/.test(css),'no cascade layers: they would lose against the unlayered panel.css');
 assert.ok(!/@import/.test(css));
 // Every top-level rule is scoped (or an @property declaration): nothing can reach the panel outside the editor.
 let depth=0,top='';const heads=[];
 for(const ch of css){if(ch==='{'){if(depth===0)heads.push(top.trim());depth++;top='';}else if(ch==='}'){depth--;top='';}else if(depth===0)top+=ch;}
 for(const head of heads)assert.ok(head.startsWith('.qa-capture-editor')||head.startsWith('@property --tw-'),'unscoped rule: '+head);
 assert.ok(!/(^|[}\s,])(html|body|button|input|img|canvas|h[1-6]|p|\*)\s*[{,]/.test(css),'no preflight element selectors');
 assert.ok(css.includes('.flex')&&css.includes('.fixed')&&css.includes('--spacing'));
});

test('the build ships the microphone permission page with its own bundled script, no inline code and no manifest change',()=>{
 // The output folder was built by the first test in this file.
 const html=readFileSync(join(out,'mic-permission.html'),'utf8');
 assert.match(html,/<script type="module" src="mic-permission.js"><\/script>/);
 assert.match(html,/<link rel="stylesheet" href="mic-permission.css">/);
 assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html),'no inline script');
 assert.ok(!/\son[a-z]+\s*=/i.test(html),'no inline event handlers');
 assert.ok(!/https?:/.test(html),'nothing remote');
 const m=JSON.parse(readFileSync(join(out,'manifest.json'),'utf8'));
 // The page is opened by the extension itself (chrome.tabs.create), so it needs no web_accessible_resources, permission or CSP change.
 assert.equal(m.web_accessible_resources,undefined);
 assert.ok(!('commands' in m)&&!('optional_permissions' in m)&&!('content_scripts' in m));
 assert.deepEqual(m.permissions,['activeTab','scripting','storage','sidePanel']);
 assert.ok(!/audioCapture|microphone/i.test(JSON.stringify(m)),'the manifest does not mention the microphone');
 const script=readFileSync(join(out,'mic-permission.js'),'utf8');
 assert.ok(script.includes('getUserMedia'));
 assert.ok(!/\beval\(|new Function\(/.test(script),'no eval in the page bundle');
});
