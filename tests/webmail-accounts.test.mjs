import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {simpleParser as parseMime} from "mailparser";
import {buildWebmailMime} from "../lib/webmail-mime.ts";
import {discoverWebmailFolders,parseWebmailFolder,signedMailText,webmailRecipients,webmailSignature} from "../lib/webmail-folders.ts";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {readWebmailAccounts,webmailAccountId,webmailCookie,webmailLimit,webmailSessionSeconds} from "../lib/webmail-accounts.ts";

import {webmailSalesContext} from "../lib/webmail-sales.ts";

const tenant={company:"fixture-alfa",actor:"operador"};
const other={company:"fixture-beta",actor:"operador"};
const sample="primeiro@example.com";
const sample2="segundo@example.com";

test("separates sessions by company and actor; keeps existing legacy session without duplication",()=>{
 const now=10000;
 const make=(scope,user,name,until=20000)=>({name,value:JSON.stringify({purpose:webmailCookie,...scope,user,pass:"fixture",until})});
 const id=webmailAccountId(tenant,sample);
 const encoded=[make(tenant,sample,webmailCookie),make(tenant,sample,webmailCookie+"_"+id),
  make(other,sample2,webmailCookie+"_"+webmailAccountId(other,sample2)),
  make(tenant,"expirado@example.com",webmailCookie+"_"+webmailAccountId(tenant,"expirado@example.com"),now)];
 const accounts=readWebmailAccounts(encoded,tenant,x=>x,now);
 assert.equal(accounts.size,1);
 assert.equal(accounts.get(id).name,webmailCookie+"_"+id);
 assert.equal(readWebmailAccounts(encoded,{...tenant,actor:"outra-pessoa"},x=>x,now).size,0);
 assert.equal(readWebmailAccounts(encoded,other,x=>x,now).size,1);
 assert.equal(webmailAccountId(tenant," PRIMEIRO@example.com "),id);
});

test("two mailboxes retain independent cookies, provider check, inbox reads, and reply identity",async()=>{
 const cookies=new Map();
 const stored=new Map();
 const outbound=[],copies=[];
 let scope={companyId:tenant.company,session:{companySlug:"alfa"},actor:{username:tenant.actor,canWrite:true}};
 let canViewClients=true, canViewOrders=true, verifiedCompany=tenant.company, stateReads=0;
 const source=await readFile(new URL("../app/api/atendimento/webmail/route.ts",import.meta.url),"utf8");
 const code=stripTypeScriptTypes(source).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 const box=new Map([[sample,{next:9,validity:88}], [sample2,{next:23,validity:99}]]);
 class ImapFlow{
  constructor({auth}){this.auth=auth;this.capabilities=new Map([["MOVE",true]]);}
  on(){}
  async connect(){if(this.auth.pass==="wrong")throw Object.assign(Error("provider private text"),{authenticationFailed:true});if(!box.has(this.auth.user))throw Error("fixture unavailable");}
  async mailboxOpen(){const row=box.get(this.auth.user);this.mailbox={uidValidity:row.validity,uidNext:row.next,exists:1};}
  async search(query){return query.header?[]:[7];}
  async list(){return [{path:"Sent",name:"Sent",specialUse:"\\Sent"},{path:"Spam",name:"Spam",specialUse:"\\Junk"},{path:"Drafts",name:"Drafts",specialUse:"\\Drafts"}];}
  async append(path,raw){copies.push([this.auth.user,path,(await parseMime(raw)).subject]);return {uid:12};}
  async messageMove(){return {uid:13};}
  async fetchAll(){return [{uid:7,flags:new Set(),envelope:{subject:this.auth.user}}];}
  async fetchOne(_id,fields){return fields.size?{size:12}:{source:this.auth.user};}
  close(){}
 }
 const handler=runInNewContext(code+"\n({GET,POST})",{
  Buffer,randomUUID,buildWebmailMime,discoverWebmailFolders,parseWebmailFolder,signedMailText,webmailRecipients,webmailSignature,ImapFlow,readWebmailAccounts,webmailAccountId,cookie:webmailCookie,webmailLimit,webmailSessionSeconds,
  encryptTenantSecret:x=>x,decryptTenantSecret:x=>x,chatAccess:()=>scope,
  savedWebmailAccounts:async scope=>new Map(stored.get(JSON.stringify(scope))||[]),
  saveWebmailAccount:async(scope,id,login)=>{const key=JSON.stringify(scope),accounts=stored.get(key)||new Map();if(login)accounts.set(id,{id,name:"",login});else accounts.delete(id);stored.set(key,accounts);},process:{env:{}},
  hasPermission:(_session,key)=>key==="clientes.visualizar"?canViewClients:canViewOrders,
  getState:async()=>{stateReads++;return {ok:true,json:async()=>({canonicalCompanyId:verifiedCompany,state:{customers:[{id:"C-1",name:"Cliente de teste",email:"destino@example.com"}],serviceOrders:[{id:"OS-1",customerId:"C-1",status:"Aberta"}]}})};},
  webmailSalesContext,
  NextResponse:{json:(body,{status})=>({body,status,cookies:{set:(name,value,opts)=>{if(opts.maxAge)cookies.set(name,value);else cookies.delete(name);}}})},
  simpleParser:async source=>({subject:source,headers:new Map(),from:{value:[{address:"destino@example.com"}]},attachments:[]}),
  nodemailer:{createTransport:({auth})=>({sendMail:async msg=>{const mail=await parseMime(msg.raw);outbound.push([auth.user,msg.envelope.from,mail.subject,mail.text.trim(),msg.envelope.to,mail.bcc]);return {accepted:["destino@example.com"]};},close(){}})},
 });
 const get=(url="")=>handler.GET(req(url));
 const post=(body,origin="https://fixture.example")=>handler.POST(req("",body,origin));
 const req=(url,body,origin="https://fixture.example")=>({cookies:{getAll:()=>Array.from(cookies,([name,value])=>({name,value})),get:name=>cookies.has(name)?{value:cookies.get(name)}:undefined},
  nextUrl:new URL("https://fixture.example/webmail"+url),headers:{get:()=>origin},body:body?new Response(JSON.stringify(body)).body:null});
 assert.equal((await post({action:"connect",user:sample,pass:"test"},"https://other.example")).status,403);
 const malformed=await post({action:"connect",user:"e-mail errado",pass:"test"});
 assert.equal(malformed.body.field,"user");
 const rejected=await post({action:"connect",user:sample,pass:"wrong"});
 assert.equal(rejected.status,422);
 assert.equal(rejected.body.field,"pass");
 assert.doesNotMatch(rejected.body.error,/provider private text/);
 assert.equal(cookies.size,0);
 const first=await post({action:"connect",user:sample,pass:"test"});
 const second=await post({action:"connect",user:sample2,pass:"test"});
 const id1=first.body.accountId,id2=second.body.accountId;
 assert.equal(cookies.size,2);
 assert.equal(first.body.persistence,"session");
 assert.equal((await get("?accounts=1")).body.accounts[0].persistence,"session");
 assert.equal((await get("?account="+id1)).body.messages[0].subject,sample);
 assert.equal((await get("?account="+id2)).body.messages[0].subject,sample2);
 const watch=(await get("?watch=1")).body;
 assert.equal(watch.markers.find(x=>x.id===id2).marker,"99:23");
 assert.equal(watch.inbox.items.length,2);
 assert.equal(watch.inbox.items.find(x=>x.accountId===id2).subject,sample2);
 assert.equal(watch.inbox.items.find(x=>x.accountId===id2).validity,"99");
 assert.ok(!JSON.stringify(watch).includes('"text"'));
 assert.ok(!JSON.stringify(watch).includes('"pass"'));
 assert.equal((await post({action:"reply",account:"outro",uid:7,validity:"99",text:"resposta de teste"})).status,403);
 assert.equal((await post({action:"reply",account:id2,uid:7,validity:"88",text:"resposta de teste"})).status,400);
 assert.equal((await post({action:"reply",account:id2,uid:7,validity:"99",text:"resposta de teste"})).status,200);
 assert.deepEqual(outbound,[[sample2,sample2,"Re: "+sample2,"resposta de teste",["destino@example.com"],undefined]]);
 assert.deepEqual(copies,[[sample2,"Sent","Re: "+sample2]]);
 assert.equal((await post({action:"signature",account:id2,text:"Equipe 2"})).status,200);
 assert.equal((await get("?account="+id2+"&signature=1")).body.signature,"Equipe 2");
 assert.equal((await get("?account="+id1+"&signature=1")).body.signature,"");
 assert.ok((await get("?account="+id2+"&folders=1")).body.folders.includes("junk"));
 assert.equal((await post({action:"move",account:id2,folder:"inbox",target:"junk",uid:7,validity:"99"})).status,200);
 assert.equal((await post({action:"draft",account:id2,to:"",subject:"Rascunho",text:"Não enviar"})).status,200);
 assert.equal(outbound.length,1);
 assert.equal((await post({action:"compose",account:id2,to:"destino@example.com",bcc:"oculto@example.com",subject:"Novo assunto",text:"Novo e-mail"})).status,200);
 assert.equal(outbound[1][3],"Novo e-mail\n\n-- \nEquipe 2");
 assert.deepEqual(Array.from(outbound[1][4]),["destino@example.com","oculto@example.com"]);
 assert.equal(outbound[1][5],undefined);
 assert.deepEqual(copies.map(x=>x[1]),["Sent","Drafts","Sent"]);
 scope={...scope,actor:{...scope.actor,canWrite:false}};
 assert.equal((await post({action:"reply",account:id2,uid:7,validity:"99",text:"resposta de teste"})).status,403);
 scope={...scope,companyId:other.company};
 assert.equal((await get("?watch=1")).body.accounts.length,0);
 scope={...scope,companyId:tenant.company};
 assert.equal((await post({action:"disconnect",account:id2})).status,200);
 assert.equal((await get("?account="+id2)).body.connected,false);
 assert.equal((await get("?account="+id1)).body.connected,true);
 assert.equal(outbound.length,2);
 const ref="?account="+id1+"&uid=7&validity=88&context=1";
 const crm=await get(ref);
 assert.equal(crm.status,200);
 assert.equal(crm.body.customer.id,"C-1");
 canViewOrders=false;
 assert.equal((await get(ref)).body.orders.length,0);
 canViewClients=false;
 assert.equal((await get(ref)).status,403);
 assert.equal(stateReads,2);
 canViewClients=true;verifiedCompany=other.company;
 assert.equal((await get(ref)).status,403);
 assert.equal(outbound.length,2);
 const saved=await post({action:"connect",user:sample2,pass:"test",remember:true});
 assert.equal(saved.status,200);assert.equal(saved.body.persistence,"saved");assert.ok([...cookies.keys()].some(name=>name.endsWith("_"+id2)));
 cookies.clear();assert.equal((await get("?account="+id2)).body.connected,true);
 assert.equal((await get("?accounts=1")).body.accounts[0].persistence,"saved");
 scope={...scope,companyId:other.company};assert.equal((await get("?account="+id2)).body.connected,false);
 scope={...scope,companyId:tenant.company};assert.equal((await post({action:"disconnect",account:id2})).status,200);
 assert.equal((await get("?account="+id2)).body.connected,false);
});
