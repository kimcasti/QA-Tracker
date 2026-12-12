import DOMPurify from 'dompurify';
import {t} from './strings';
declare const chrome: any;

/** HTML is never rendered directly. Keep a local HTML subset, never SVG/events or executable URLs. */
export function sanitizeEvidence(value?: string | null): string {
 const clean=DOMPurify.sanitize(String(value||''),{ALLOWED_TAGS:['p','br','strong','b','em','i','u','s','ul','ol','li','a','img','table','thead','tbody','tr','th','td','span','div'],ALLOWED_ATTR:['src','alt','title','href','colspan','rowspan','data-type','data-checked','start'],ALLOW_DATA_ATTR:false});
 const doc=new DOMParser().parseFromString(clean,'text/html');
 for(const image of doc.querySelectorAll('img')){
  const src=image.getAttribute('src')||'';
  if(/^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/]+=*$/i.test(src))continue;
  try{const u=new URL(src);if(['http:','https:'].includes(u.protocol)&&!u.username&&!u.password)continue;}catch{/* remove below */}
  image.remove();
 }
 for(const link of doc.querySelectorAll('a')){try{const u=new URL(link.getAttribute('href')||'');if(!['http:','https:'].includes(u.protocol)||u.username||u.password)link.removeAttribute('href');}catch{link.removeAttribute('href');}}
 return doc.body.innerHTML;
}
export function evidenceImageSources(value:string):string[]{const doc=new DOMParser().parseFromString(sanitizeEvidence(value),'text/html');return Array.from(doc.querySelectorAll('img')).map(img=>img.getAttribute('src')||'');}

export type Environment = { id: string; web: string; api: string; production: boolean };
/** Resolve only verified frontend/API pairs; never derive an API hostname from an arbitrary URL. */
export function profileFromUrl<T extends Environment>(value: string, profiles: readonly T[]): T | undefined {
 try { const url=new URL(value);if(url.username||url.password)return undefined;return profiles.find(p=>p.web===url.origin); }
 catch { return undefined; }
}
export async function detectActiveProfile<T extends Environment>(profiles: readonly T[],browser=chrome): Promise<T|undefined> {
 const [tab]=await browser.tabs.query({active:true,currentWindow:true});
 return profileFromUrl(tab?.url||'',profiles);
}
// Chrome host patterns cannot restrict ports. Credential extraction and API transport do.
export function permissionOrigins(profile:Environment):string[]{return [...new Set([profile.api,profile.web].map(value=>{const u=new URL(value);return u.protocol+'//'+u.hostname+'/*';}))];}
export async function connect(profile: Environment, acknowledged: boolean, browser = chrome): Promise<string> {
  if (profile.production && !acknowledged) throw new Error(t('connect.needsAck'));
  const granted = await browser.permissions.request({ origins: permissionOrigins(profile) });
  if (!granted) throw new Error(t('connect.permissionDenied'));
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  let origin = ''; try { origin = new URL(tab?.url || '').origin; } catch { /* reject below */ }
  if (!tab?.id || origin !== profile.web) throw new Error(t('connect.wrongTab'));
  const results = await browser.scripting.executeScript({ target: { tabId: tab.id }, world: 'ISOLATED', args: [profile.web], func: (expectedOrigin: string) => { if (location.origin !== expectedOrigin) return null; return sessionStorage.getItem('qa_tracker_api_jwt') || localStorage.getItem('qa_tracker_api_jwt'); } });
  const jwt = results?.[0]?.result;
  if (typeof jwt !== 'string' || !jwt) throw new Error(t('connect.noSession'));
  await browser.storage.session.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
  await browser.storage.session.set({ connection: { profileId: profile.id, jwt } });
  return jwt;
}
