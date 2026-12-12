/** Public-link resolution only: never use aliases for account credential access. */
export type UatProfile = {id:string;web:string;api:string;publicUatOrigins?:readonly string[]};
export function resolveUatLink<T extends UatProfile>(input:string,profiles:readonly T[]):{profile:T;token:string;url:string}|undefined {
 if(typeof input!=='string')return undefined;
 const value=input.trim();
 // Match the pasted spelling before URL parsing can repair slashes, whitespace or dot paths.
 const match=/^(https?:\/\/[^\/\s\\?#@%]+)\/uat\/([a-zA-Z0-9._~-]{1,4096})\/?$/.exec(value);
 if(!match||match[2]==='.'||match[2]==='..')return undefined;
 const profile=profiles.find(p=>[p.web,...(p.publicUatOrigins||[])].includes(match[1]));
 if(!profile)return undefined;
 // HTTP is limited to the existing explicitly configured local fixture origins.
 if(match[1].startsWith('http:')&&!/^http:\/\/(?:localhost|127\.0\.0\.1):(?:3000|3002)$/.test(match[1]))return undefined;
 return {profile,token:match[2],url:value};
}
