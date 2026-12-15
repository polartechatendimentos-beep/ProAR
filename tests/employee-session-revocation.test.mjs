import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {employeeVersionDecision,employeeVersionIndex,employeeSessionVersion} from "../lib/employee-session-validation.ts";
import {prepareOperationalState} from "../lib/operational-ledger.ts";
import {nextEmployeeAccessRevision} from "../lib/tenant-employee-auth.ts";
import {createSessionForUser,readSession,sessionMaxAge} from "../lib/proar-auth.ts";

const account={id:"func-1",employeeUsername:"equipe",employeePasswordHash:"synthetic-only",status:"Ativo",employeeRole:"Técnico",employeePermissions:{"Ordens de serviço":["Visualizar","Editar"]}};
const setSecret=()=>{const prior=process.env.PROAR_SESSION_SECRET;process.env.PROAR_SESSION_SECRET="mock-session-revocation-with-no-real-secret";return ()=>{if(prior===undefined)delete process.env.PROAR_SESSION_SECRET;else process.env.PROAR_SESSION_SECRET=prior;}};

test("current employee security version changes on permission removal, deactivation or identity reassignment",()=>{
 const restore=setSecret();
 try {
  const original=employeeSessionVersion("company-one",account);
  assert.equal(employeeSessionVersion("company-one",{...account,name:"Outro nome",employeePermissions:{"Ordens de serviço":["Editar","Visualizar"]}}),original);
  for(const modified of [{status:"Inativo"},{employeePermissions:{"Ordens de serviço":["Visualizar"]}},{id:"func-2"},{employeePasswordHash:"another-fixture"},{employeeRole:"Comercial"}]){
   assert.equal(employeeVersionDecision(original,employeeSessionVersion("company-one",{...account,...modified})),"reauthenticate");
  }
  assert.equal(employeeVersionDecision(original,employeeSessionVersion("company-two",account)),"reauthenticate");
 }finally{restore();}
});

test("server revisions prevent old sessions reviving when a removed grant is restored",()=>{
 const restore=setSecret();
 try{
  const initial={...account,employeeAccessRevision:"revision-one"};
  const disabled={...initial,status:"Inativo"};
  disabled.employeeAccessRevision=nextEmployeeAccessRevision(initial,disabled,()=>"revision-two");
  const restored={...disabled,status:"Ativo",employeeAccessRevision:"revision-one"};
  restored.employeeAccessRevision=nextEmployeeAccessRevision(disabled,restored,()=>"revision-three");
  assert.equal(employeeVersionDecision(employeeSessionVersion("company-one",initial),employeeSessionVersion("company-one",restored)),"reauthenticate");
  assert.equal(nextEmployeeAccessRevision(restored,{...restored,name:"novo",employeeAccessRevision:"client-value"},()=>"revision-four"),"revision-three");
 }finally{restore();}
});

test("the native employee save persists the revision and ignores replacement values from the form",()=>{
 const initial={customers:[],serviceOrders:[],moduleRecords:{Funcionários:[{...account,employeeAccessRevision:"original"}]}};
 const actor={username:"manager-fixture",can:()=>true};
 const renamed=prepareOperationalState(initial,{...initial,moduleRecords:{Funcionários:[{...account,name:"Novo nome",employeeAccessRevision:"client-value"}]}},actor);
 const disabled=prepareOperationalState(renamed,{...renamed,moduleRecords:{...renamed.moduleRecords,Funcionários:[{...renamed.moduleRecords.Funcionários[0],status:"Inativo",changeReason:"Inativação fictícia para homologação"}]}},actor);
 const restored=prepareOperationalState(disabled,{...disabled,moduleRecords:{...disabled.moduleRecords,Funcionários:[{...disabled.moduleRecords.Funcionários[0],status:"Ativo",employeeAccessRevision:"original"}]}},actor);
 assert.equal(renamed.moduleRecords.Funcionários[0].employeeAccessRevision,"original");
 assert.notEqual(disabled.moduleRecords.Funcionários[0].employeeAccessRevision,"original");
 assert.notEqual(restored.moduleRecords.Funcionários[0].employeeAccessRevision,"original");
 assert.notEqual(restored.moduleRecords.Funcionários[0].employeeAccessRevision,disabled.moduleRecords.Funcionários[0].employeeAccessRevision);
});

test("employee index does not authorize stale fallbacks, foreign tenants, duplicates, or inactive accounts",()=>{
 const restore=setSecret();
 try {
  const rows=[{id:"company-one",companyId:"company-one",employees:[]},{id:"main",companyId:"company-one",employees:[account]}];
  const run=employees=>employeeVersionIndex("company-one",["company-one","main"],[{...rows[0],employees},rows[1]]);
  assert.equal(run([]).has("equipe"),false);
  assert.equal(run([{...account,status:"Inativo"}]).has("equipe"),false);
  assert.equal(run([account,{...account,employeeUsername:"EQUIPE",id:"func-2"}]).has("equipe"),false);
  assert.equal(run([account]).get("equipe"),employeeSessionVersion("company-one",account));
  assert.equal(employeeVersionIndex("company-two",["main"],rows).size,0);
 }finally{restore();}
});

test("employee cookies carry version and have shorter expirations; other accounts are unaffected",()=>{
 const restore=setSecret();
 try {
  const legacy={username:"equipe",displayName:"Equipe",companyId:"company-one",role:"Técnico",permissions:[],legacy:true,employeeVersion:employeeSessionVersion("company-one",account)};
  assert.equal(readSession(createSessionForUser(legacy))?.employeeVersion,legacy.employeeVersion);
  assert.equal(sessionMaxAge(legacy),4*3600);
  assert.equal(sessionMaxAge({...legacy,role:"Administrador"}),2*3600);
  assert.equal(sessionMaxAge({...legacy,legacy:false}),12*3600);
  assert.equal(employeeVersionDecision(undefined,legacy.employeeVersion),"reauthenticate");
 }finally{restore();}
});

const source=stripTypeScriptTypes(await readFile(new URL("../proxy.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/export /g,"");
function request(decision,{path="/api/state",method="GET",legacy=true}={}){
 const response=(kind,body,options)=>({kind,body,status:options?.status,headers:new Headers(),cookies:{values:[],set(...args){this.values.push(args)}}});
 const proxy=runInNewContext(source+"\nproxy;",{
  Headers,readSession:()=>({legacy}),validateEmployeeAccess:async()=>decision,
  NextResponse:{json:(body,options)=>response("json",body,options),next:()=>response("next")},
  normalizeHost:()=>"polartech.proar.online",rootDomain:()=>"proar.online",tenantSlugFromHost:()=>"polartech",
 });
 return proxy({method,nextUrl:{pathname:path},headers:new Headers(),cookies:{get:key=>key==="proar_session"?{value:"verified-cookie-fixture"}:undefined}});
}
test("gateway allows live access, clears revoked employee session, and preserves cookie on retryable failure",async()=>{
 assert.equal((await request("valid")).kind,"next");
 const revoked=await request("reauthenticate",{path:"/api/mobile/orders",method:"POST"});
 assert.equal(revoked.status,401);
 assert.equal(revoked.cookies.values[0][0],"proar_session");
 assert.equal(revoked.cookies.values[0][2].maxAge,0);
 const failure=await request("unavailable");
 assert.equal(failure.status,503);
 assert.equal(failure.cookies.values.length,0);
 assert.equal((await request("reauthenticate",{path:"/api/auth",method:"POST"})).kind,"next");
 assert.equal((await request("reauthenticate",{legacy:false})).kind,"next");
});
