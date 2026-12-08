import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {readWebmailAccounts,webmailAccountId,webmailCookie,webmailLimit,webmailSessionSeconds} from "../lib/webmail-accounts.ts";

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
 const outbound=[];
 let scope={companyId:tenant.company,actor:{username:tenant.actor,canWrite:true}};
 const source=await readFile(new URL("../app/api/atendimento/webmail/route.ts",import.meta.url),"utf8");
 const code=stripTypeScriptTypes(source).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 const box=new Map([[sample,{next:9,validity:88}], [sample2,{next:23,validity:99}]]);
 class ImapFlow{
  constructor({auth}){this.auth=auth;}
  on(){}
  async connect(){if(!box.has(this.auth.user))throw Error("fixture unavailable");}
  async mailboxOpen(){const row=box.get(this.auth.user);this.mailbox={uidValidity:row.validity,uidNext:row.next};}
  async search(){return [7];}
  async fetchAll(){return [{uid:7,flags:new Set(),envelope:{subject:this.auth.user}}];}
  async fetchOne(_id,fields){return fields.size?{size:12}:{source:this.auth.user};}
  close(){}
 }
 const handler=runInNewContext(code+"\n({GET,POST})",{
  ImapFlow,readWebmailAccounts,webmailAccountId,cookie:webmailCookie,webmailLimit,webmailSessionSeconds,
  encryptTenantSecret:x=>x,decryptTenantSecret:x=>x,chatAccess:()=>scope,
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
});
