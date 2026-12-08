// Offline real SurfaceCard + ProjectWireframes with the compiled shared stylesheet.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import ts from 'typescript';
import {build} from 'esbuild';
import {compile} from '@tailwindcss/node';
import {Scanner} from '@tailwindcss/oxide';
import {chromium,expect} from '@playwright/test';
const scratch=process.env.QA_SECURITY_SCRATCH;
assert.ok(scratch&&!resolve(scratch).startsWith(resolve('.')),'External scratch required');await mkdir(scratch,{recursive:true});
const about=await readFile('src/components/AboutView.tsx','utf8');const ast=ts.createSourceFile('AboutView.tsx',about,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const declarations=new Map();let panelClass;
function visit(node){
 if(ts.isFunctionDeclaration(node)&&['SurfaceCard','IconBadge'].includes(node.name?.text))declarations.set(node.name.text,node.getText(ast));
 if(ts.isJsxOpeningElement(node)&&node.tagName.getText(ast)==='SurfaceCard'){
  const attrs=node.attributes.properties.filter(ts.isJsxAttribute);const title=attrs.find(a=>a.name.getText(ast)==='title');
  if(title?.initializer&&ts.isStringLiteral(title.initializer)&&title.initializer.text==='Insights con IA y brief de wireframe'){
   const attr=attrs.find(a=>a.name.getText(ast)==='className');panelClass=attr?.initializer&&ts.isStringLiteral(attr.initializer)?attr.initializer.text:'';
  }
 }
 ts.forEachChild(node,visit);
}
visit(ast);assert.equal(declarations.size,2);assert.notEqual(panelClass,undefined,'Find the actual insights panel');
const compiled=await compile(await readFile('src/index.css','utf8'),{base:process.cwd(),onDependency:()=>{}});
const scanner=new Scanner({sources:[{base:resolve('src'),pattern:'**/*.{ts,tsx}',negated:false}]});const css=compiled.build(scanner.scan());
const bundle=await build({stdin:{contents:`import React from 'react';import{createRoot}from'react-dom/client';import{App,ConfigProvider,Card,Typography}from'antd';import{softSurface}from'./src/theme/palette';import{ProjectWireframes}from'./src/components/about/ProjectWireframes';const{Title}=Typography;${[...declarations.values()].join('\n')}
createRoot(document.getElementById('root')).render(<ConfigProvider theme={{token:{motion:false}}}><App><SurfaceCard title="Insights con IA y brief de wireframe" icon={<span>IA</span>} accent="#6d28d9" className={${JSON.stringify(panelClass)}}><Card className="qa-flat-inner-control" size="small">Bloque independiente</Card><ProjectWireframes projectId="project-a" hasBrief canGenerate/></SurfaceCard><SurfaceCard title="Acceso al proyecto" icon={<span>A</span>} accent="#2563eb" className="qa-flat-control">Control sin cambios</SurfaceCard></App></ConfigProvider>);`,loader:'tsx',resolveDir:process.cwd()},bundle:true,write:false,platform:'browser',format:'iife',jsx:'automatic',alias:{'@rc-component/motion':resolve('node_modules/@rc-component/motion/es/index.js')},define:{'import.meta.env':JSON.stringify({VITE_API_URL:'/__qa_api',VITE_USE_SERVICE_AUTH:'false'})},logLevel:'silent'});
const script=bundle.outputFiles.find(f=>f.path.endsWith('.js'))?.text||bundle.outputFiles[0].text;
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j9H0AAAAASUVORK5CYII=';
const versions=[{id:'latest',status:'partial',createdAt:'2026-01-02T12:00:00Z',stitchUrl:'https://stitch.withgoogle.com/projects/124',screens:[{id:'first',title:'Acceso ficticio',imageDataUrl:png},{id:'second',title:'Captura ficticia'}]},{id:'older',status:'completed',createdAt:'2026-01-01T12:00:00Z',stitchUrl:'https://stitch.withgoogle.com/projects/123',screens:[{id:'previous',title:'Diseño anterior',imageDataUrl:png}]}];
const browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1280,height:900}});const unexpected=[],writes=[],errors=[],checks=[];
page.on('pageerror',e=>errors.push(e.message));
await page.route('**/*',route=>{const req=route.request(),url=new URL(req.url());if(req.isNavigationRequest()&&url.origin==='https://flat-fixture.invalid')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div>'});if(url.origin==='https://flat-fixture.invalid'&&url.pathname==='/__qa_api/api/ai/project/wireframes'&&req.method()==='GET')return route.fulfill({contentType:'application/json',body:JSON.stringify({data:{configured:true,versions}})});if(req.method()!=='GET')writes.push(req.method());unexpected.push(req.url());return route.abort();});
const look=locator=>locator.evaluate(el=>{const s=getComputedStyle(el);return{border:[s.borderTopWidth,s.borderRightWidth,s.borderBottomWidth,s.borderLeftWidth],shadow:s.boxShadow}});
const flat=async(locator,label)=>{const actual=await look(locator);assert.deepEqual(actual.border,['0px','0px','0px','0px'],label+' has no border');assert.equal(actual.shadow,'none',label+' has no shadow');checks.push(label);};
try{
 await page.goto('https://flat-fixture.invalid/');await page.addStyleTag({content:css});await page.addScriptTag({content:script});await expect(page.getByRole('region',{name:'Último diseño propuesto',exact:true})).toBeVisible();
 const outer=page.locator('.qa-surface-card').first();const latest=page.getByRole('region',{name:'Último diseño propuesto',exact:true}).locator('.ant-card').first();
 await flat(outer,'insights outer panel');await flat(latest,'latest design card');
 const header=await latest.locator('.ant-card-head').evaluate(el=>({border:getComputedStyle(el).borderBottomWidth,shadow:getComputedStyle(el).boxShadow}));assert.equal(header.border,'0px');assert.equal(header.shadow,'none');checks.push('design header without divider or shadow');
 for(const selector of ['.qa-flat-control','.qa-flat-inner-control']){const control=await look(page.locator(selector));assert.ok(control.border.some(width=>parseFloat(width)>0),'Other cards keep their borders');assert.notEqual(control.shadow,'none','Other cards keep their shadows');checks.push(selector+' unaffected');}
 const toggle=page.getByRole('button',{name:'Historial de diseños (1)',exact:true});await toggle.click();await expect(page.getByRole('img',{name:'Diseño anterior',exact:true})).toBeVisible();await flat(page.getByRole('region',{name:'Historial de diseños',exact:true}).locator('.ant-card').first(),'historical design card');await toggle.click();await expect(toggle).toHaveAttribute('aria-expanded','false');
 await page.screenshot({path:join(scratch,'flat-surfaces-desktop.png'),fullPage:true,animations:'disabled'});
 await page.setViewportSize({width:390,height:844});await flat(outer,'mobile insights panel');await flat(latest,'mobile latest card');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);checks.push('mobile has no horizontal overflow');await page.screenshot({path:join(scratch,'flat-surfaces-mobile.png'),fullPage:true,animations:'disabled'});
 assert.deepEqual(writes,[]);assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);checks.push('zero writes or external requests');const result={passed:true,checks,externalRequests:unexpected.length,writes:writes.length,pageErrors:errors};await writeFile(join(scratch,'flat-surfaces-results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{await browser.close();}
