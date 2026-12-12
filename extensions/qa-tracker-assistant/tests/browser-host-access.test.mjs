import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {mkdtemp,rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {buildExtension} from './build-fixture.mjs';
const dir=fileURLToPath(new URL('..',import.meta.url));
const scratch=join(process.env.LOCALAPPDATA,'hermes/cache/scratch');
test('real browser exposes active approved QA URL before API permission without tabs-wide access',async()=>{
 const profile=await mkdtemp(join(scratch,'qa-url-permission-'));const built=await buildExtension('qa-url-permission-build-');let context;
 try{
  context=await chromium.launchPersistentContext(profile,{channel:process.env.QA_ASSISTANT_BROWSER_CHANNEL||'chromium',headless:true,args:['--disable-extensions-except='+built.out,'--load-extension='+built.out]});
  const origin='https://qa-tracker-client.sandbox.digheontech.com';let unexpected=0;
  await context.route('**/*',async route=>{
   if(new URL(route.request().url()).origin===origin)return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Synthetic QA page</title><p>No account or API data</p>'});
   unexpected++;return route.abort();
  });
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:12000});
  const page=await context.newPage();await page.goto(origin+'/projects/synthetic/testing');await page.bringToFront();
  const state=await worker.evaluate(async()=>{
   const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
   return {origin:tab?.url?new URL(tab.url).origin:null,activeIndex:tab?.index,frontendGranted:await chrome.permissions.contains({origins:['https://qa-tracker-client.sandbox.digheontech.com/*']}),apiGranted:await chrome.permissions.contains({origins:['https://qa-tracker-api.sandbox.digheontech.com/*']}),allPermissions:await chrome.permissions.getAll()};
  });
  console.log('Real browser permission boundary: '+JSON.stringify(state));
  assert.equal(state.origin,origin,'Active QA address must be visible before requesting backend permission');
  assert.equal(state.frontendGranted,true);assert.equal(state.apiGranted,false);
  assert.ok(!state.allPermissions.permissions.includes('tabs'));
  assert.ok(!state.allPermissions.origins.includes('<all_urls>'));
  assert.equal(unexpected,0);
  await context.route('https://unrelated.example/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Unrelated synthetic page</title>'}));
  await page.goto('https://unrelated.example/test');await page.bringToFront();
  const hidden=await worker.evaluate(async()=>{const [tab]=await chrome.tabs.query({active:true,currentWindow:true});return {hasUrl:typeof tab?.url==='string',granted:await chrome.permissions.contains({origins:['https://unrelated.example/*']})};});
  assert.deepEqual(hidden,{hasUrl:false,granted:false},'Unrelated sites must remain unreadable');
 }finally{if(context)await context.close();await rm(profile,{recursive:true,force:true});await built.cleanup();}
});
