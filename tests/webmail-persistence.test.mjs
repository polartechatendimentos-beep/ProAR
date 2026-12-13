import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {createHash} from "node:crypto";
import {webmailAccountId,webmailLimit} from "../lib/webmail-accounts.ts";
test("persistent webmail isolates users, stores sealed data, retries conflict and revokes access",async()=>{
 const rows=new Map(),secrets=new Map();
 let conflicts=1,attempts=0;
 const code=stripTypeScriptTypes(await readFile(new URL("../lib/webmail-persistence.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 const api=runInNewContext(code+"\n({savedWebmailAccounts,saveWebmailAccount})",{
  createHash,webmailAccountId,webmailLimit,encodeURIComponent,
  chatDb:async()=>({url:"https://fixture.invalid",key:"fixture"}),tenantHeaders:()=>({}),
  databaseFetch:async url=>{const id=new URL(url).searchParams.get("id").slice(3);return {ok:true,json:async()=>rows.has(id)?[{payload:rows.get(id)}]:[]};},
  encryptTenantSecret:value=>{const sealed="sealed-"+secrets.size;secrets.set(sealed,value);return sealed;},
  decryptTenantSecret:value=>secrets.get(value),
  commitJsonState:async(_fetch,_url,_headers,id,_previous,payload)=>{attempts++;if(conflicts-- >0)return {ok:false,conflict:true};rows.set(id,payload);return {ok:true};}
 });
 const scope={company:"company-a",actor:"actor-a"},login={user:"fixture@example.com",pass:"fixture-secret"},id=webmailAccountId(scope,login.user);
 await api.saveWebmailAccount(scope,id,login);
 assert.equal(attempts,2);
 assert.ok(!JSON.stringify([...rows.values()]).includes(login.pass));
 assert.equal((await api.savedWebmailAccounts(scope)).get(id).login.pass,login.pass);
 assert.equal((await api.savedWebmailAccounts({...scope,actor:"actor-b"})).size,0);
 assert.equal((await api.savedWebmailAccounts({...scope,company:"company-b"})).size,0);
 await api.saveWebmailAccount(scope,id,null);
 assert.equal((await api.savedWebmailAccounts(scope)).size,0);
});
