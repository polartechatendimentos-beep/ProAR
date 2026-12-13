import test from "node:test";
import assert from "node:assert/strict";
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
 const outbound=[];
 let scope={companyId:tenant.company,session:{companySlug:"alfa"},actor:{username:tenant.actor,canWrite:true}};
 let canViewClients=true, canViewOrders=true, verifiedCompany=tenant.company, stateReads=0;
 const source=await readFile(new URL("../app/api/atendimento/webmail/route.ts",import.meta.url),"utf8");
 const code=stripTypeScriptTypes(source).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 const box=new Map([[sample,{next:9,validity:88}], [sample2,{next:23,validity:99}]]);
 class ImapFlow{
  constructor({auth}){this.auth=auth;}
  on(){}
  async connect(){if(!box.has(this.auth.user))throw Error("fixture unavailable");}
  async mailboxOpen(){const row=box.get(this.auth.user);this.mailbox={uidValidity:row.validity,uidNext:row.next,exists:1};}
  async search(){return [7];}
  async fetchAll(){return [{uid:7,flags:new Set(),envelope:{subject:this.auth.user}}];}
  async fetchOne(_id,fields){return fields.size?{size:12}:{source:this.auth.user};}
  close(){}
 }
 const handler=runInNewContext(code+"\n({GET,POST})",{
  ImapFlow,readWebmailAccounts,webmailAccountId,cookie:webmailCookie,webmailLimit,webmailSessionSeconds,
  encryptTenantSecret:x=>x,decryptTenantSecret:x=>x,chatAccess:()=>scope,
  savedWebmailAccounts:async scope=>new Map(stored.get(JSON.stringify(scope))||[]),
  saveWebmailAccount:async(scope,id,login)=>{const key=JSON.stringify(scope),accounts=stored.get(key)||new Map();if(login)accounts.set(id,{id,name:"",login});else accounts.delete(id);stored.set(key,accounts);},process:{env:{}},
  hasPermission:(_session,key)=>key==="clientes.visualizar"?canViewClients:canViewOrders,
  getState:async()=>{stateReads++;return {ok:true,json:async()=>({canonicalCompanyId:verifiedCompany,state:{customers:[{id:"C-1",name:"Cliente de teste",email:"destino@example.com"}],serviceOrders:[{id:"OS-1",customerId:"C-1",status:"Aberta"}]}})};},
  webmailSalesContext,
  NextResponse:{json:(body,{status})=>({body,status,cookies:{set:(name,value,opts)=>{if(opts.maxAge)cookies.set(name,value);else cookies.delete(name);}}})},
  simpleParser:async source=>({subject:source,from:{value:[{address:"destino@example.com"}]},attachments:[]}),
  nodemailer:{createTransport:({auth})=>({sendMail:async msg=>{outbound.push([auth.user,msg.from,msg.subject]);return {accepted:["destino@example.com"]};},close(){}})},
 });
 const get=(url="")=>handler.GET(req(url));
 const post=(body,origin="https://fixture.example")=>handler.POST(req("",body,origin));
 const req=(url,body,origin="https://fixture.example")=>({cookies:{getAll:()=>Array.from(cookies,([name,value])=>({name,value}))},
  nextUrl:new URL("https://fixture.example/webmail"+url),headers:{get:()=>origin},json:async()=>body});
 assert.equal((await post({action:"connect",user:sample,pass:"test"},"https://other.example")).status,403);
 const first=await post({action:"connect",user:sample,pass:"test"});
 const second=await post({action:"connect",user:sample2,pass:"test"});
 const id1=first.body.accountId,id2=second.body.accountId;
 assert.equal(cookies.size,2);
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
 assert.equal((await post({action:"reply",account:id2,uid:7,validity:"88",text:"resposta de teste"})).status,502);
 assert.equal((await post({action:"reply",account:id2,uid:7,validity:"99",text:"resposta de teste"})).status,200);
 assert.deepEqual(outbound,[[sample2,sample2,"Re: "+sample2]]);
 scope={...scope,actor:{...scope.actor,canWrite:false}};
 assert.equal((await post({action:"reply",account:id2,uid:7,validity:"99",text:"resposta de teste"})).status,403);
 scope={...scope,companyId:other.company};
 assert.equal((await get("?watch=1")).body.accounts.length,0);
 scope={...scope,companyId:tenant.company};
 assert.equal((await post({action:"disconnect",account:id2})).status,200);
 assert.equal((await get("?account="+id2)).body.connected,false);
 assert.equal((await get("?account="+id1)).body.connected,true);
 assert.equal(outbound.length,1);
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
 assert.equal(outbound.length,1);
 const saved=await post({action:"connect",user:sample2,pass:"test",remember:true});
 assert.equal(saved.status,200);assert.equal(cookies.size,1);
 cookies.clear();assert.equal((await get("?account="+id2)).body.connected,true);
 scope={...scope,companyId:other.company};assert.equal((await get("?account="+id2)).body.connected,false);
 scope={...scope,companyId:tenant.company};assert.equal((await post({action:"disconnect",account:id2})).status,200);
 assert.equal((await get("?account="+id2)).body.connected,false);
});
