import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {createCipheriv,createDecipheriv,randomBytes} from "node:crypto";
import {mailVaultId,decodeMailVault,sealMailVault,mailVaultAccounts} from "../lib/webmail-vault-model.ts";
import {webmailAccountId,webmailLimit} from "../lib/webmail-accounts.ts";
const scope={company:"fixture-alfa",actor:"operador"},key=randomBytes(32);
const encrypt=value=>{const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,iv);return Buffer.concat([iv,cipher.update(value),cipher.final(),cipher.getAuthTag()]).toString("base64url");};
const decrypt=value=>{const bytes=Buffer.from(value,"base64url"),cipher=createDecipheriv("aes-256-gcm",key,bytes.subarray(0,12));cipher.setAuthTag(bytes.subarray(-16));return Buffer.concat([cipher.update(bytes.subarray(12,-16)),cipher.final()]).toString();};
const account=(user)=>{const id=webmailAccountId(scope,user);return {id,name:"",login:{user,pass:"fixture-secret"}};};
test("encrypted vault is scoped and does not expose credentials",()=>{
 const a=account("a@example.com"),sealed=sealMailVault(scope,new Map([[a.id,a]]),encrypt);
 assert.ok(!sealed.includes("fixture-secret"));
 assert.equal(decodeMailVault(scope,sealed,decrypt).get(a.id).login.user,"a@example.com");
 assert.throws(()=>decodeMailVault({...scope,actor:"other"},sealed,decrypt));
 assert.throws(()=>decodeMailVault({...scope,company:"other"},sealed,decrypt));
 assert.notEqual(mailVaultId(scope),mailVaultId({...scope,actor:"other"}));
});
test("store migrates valid legacy credentials once, persists across sessions and refuses stale writes",async()=>{
 const raw=await readFile(new URL("../lib/webmail-vault-store.ts",import.meta.url),"utf8");
 const code=stripTypeScriptTypes(raw).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 const rows=new Map();let unavailable=false,conflict=false;
 const databaseFetch=async(url,init)=>{
  if(unavailable)return Response.json({}, {status:503});
  const params=new URL(url).searchParams,id=params.get("id")?.slice(3),row=rows.get(id);
  if(!init.method)return Response.json(row?[row]:[]);
  const body=JSON.parse(init.body);
  if(init.method==="POST"){if(rows.has(body.id))return Response.json([]);rows.set(body.id,body);return Response.json([body]);}
  if(conflict){conflict=false;return Response.json([]);}
  if(!row||params.get("updated_at")!=="eq."+row.updated_at)return Response.json([]);
  const saved={id,...body};rows.set(id,saved);return Response.json([saved]);
 };
 const persist=runInNewContext(code+"\npersistentMailAccounts",{Date,Map,encodeURIComponent,databaseFetch,resolveTenantDb:async()=>({url:"https://fixture.example",key:"test"}),tenantHeaders:()=>({}),encryptTenantSecret:encrypt,decryptTenantSecret:decrypt,decodeMailVault,sealMailVault,mailVaultAccounts,mailVaultId,webmailLimit});
 const a=account("a@example.com"),b=account("b@example.com"),legacy=new Map([[a.id,a]]);
 assert.equal((await persist(scope,legacy)).size,1);
 assert.equal((await persist(scope,new Map())).size,1);
 conflict=true;assert.equal((await persist(scope,new Map(),items=>items.set(b.id,b))).size,2);
 unavailable=true;await assert.rejects(()=>persist(scope,new Map()),/cofre/i);
 unavailable=false;assert.equal((await persist(scope,new Map())).size,2);
 await persist(scope,legacy,items=>items.clear());
 assert.equal((await persist(scope,legacy)).size,0);
 assert.ok(!JSON.stringify([...rows.values()]).includes("fixture-secret"));
});
