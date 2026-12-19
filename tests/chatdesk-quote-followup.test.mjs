import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {appendQuoteFollowUp,nextQuoteFollowUp} from "../lib/chatdesk-quote-followup.ts";
import {chatSectors} from "../lib/chatdesk-local.ts";

const now=new Date("2026-12-19T02:00:00Z"),company="teste",phone="5517999991234";
const hash=parts=>createHash("sha256").update(JSON.stringify(parts)).digest("hex");
const row={companyId:company,phone,name:"Cliente fictício",sector:"Comercial",stage:"Orçamento",assignee:"ana",revision:7,optOut:false,botPaused:true,requests:[],updatedAt:now.toISOString(),messages:[]};
const quote={id:"ORC-1",crmSourceEventId:"evento-1",crmContactKey:hash([company,phone]),crmLeadKey:hash([company,phone,"evento-1"]),customerId:"CLI-1",status:"Enviado",endDate:"2026-12-18",updatedAt:"2026-12-16T23:00:00Z"};
const state=(extra={})=>({_companyId:company,customers:[{id:"CLI-1",name:"Cliente fictício",phone,status:"Ativo"}],serviceOrders:[],moduleRecords:{Orçamentos:[{...quote,...extra}]}});
const inbound=(time,extra={})=>({id:"i",direction:"in",text:"Retorno",at:time,...extra});
const candidate=nextQuoteFollowUp(state(),row,now);
const append=(chat=row,data=state())=>appendQuoteFollowUp(data,chat,candidate,company,phone,now);

test("somente orçamento vigente em negociação com cliente único, sem OS/venda vinculada ou nova resposta",()=>{
 assert.equal(candidate.budgetId,"ORC-1");
 for(const extra of [{status:"Cancelado"},{endDate:"2026-12-17"},{approvalRequired:true},{updatedAt:"2026-12-18T00:00:00Z"},{serviceOrderId:"OS-1"}])assert.equal(nextQuoteFollowUp(state(extra),row,now),undefined);
 for(const chat of [{...row,optOut:true},{...row,stage:"Concluído"},{...row,messages:[inbound(quote.updatedAt)]},{...row,messages:[inbound("2026-12-18T00:00:00Z")]}])assert.equal(nextQuoteFollowUp(state(),chat,now),undefined);
 assert.ok(nextQuoteFollowUp(state(),{...row,messages:[inbound("2026-12-18T00:00:00Z",{historicalInbound:true})]},now));
 assert.equal(nextQuoteFollowUp({...state(),serviceOrders:[{id:"OS-1",sourceBudgetId:"ORC-1",customerId:"outro"}]},row,now),undefined);
 assert.equal(nextQuoteFollowUp({...state(),moduleRecords:{Orçamentos:[quote],Vendas:[{sourceBudgetId:"ORC-1"}]}},row,now),undefined);
 assert.equal(nextQuoteFollowUp({...state(),moduleRecords:{Orçamentos:[quote,{...quote,id:"ORC-2"}]}},row,now),undefined);
});

test("recibo impede duplicidade mesmo depois da conclusão, substituição ou perda de evento histórico",()=>{
 const original=[{id:"older",direction:"note",text:"Histórico interno",at:quote.updatedAt}];
 const updated=append({...row,messages:original});
 assert.equal(updated.followUpTask.ownerUsername,"ana");
 assert.equal(updated.messages[0],original[0]); assert.equal(updated.messages[1].direction,"event");
 assert.equal(updated.quoteFollowUpReceipts.length,1);
 assert.equal(append(updated),null);
 assert.equal(append({...updated,followUpTask:{id:"outra",status:"Concluída"},messages:original}),null);
 const oldId=`auto-48h-${quote.crmLeadKey.slice(0,28)}`;
 assert.equal(append({...row,messages:[{id:oldId,direction:"event",actor:"system-cron",at:quote.updatedAt}]}),null);
 assert.equal(append({...row,companyId:"outra"}),null);
 assert.equal(append({...row,messages:Array(1500).fill(original[0])}),null);
 assert.equal(append({...row,quoteFollowUpReceipts:Array(300).fill("legado")}),null);
});

test("cron revalida estado e uma disputa de revisão grava no máximo uma tarefa",async()=>{
 const path=new URL("../app/api/cron/crm-followups/route.ts",import.meta.url);
 const source=stripTypeScriptTypes(await readFile(path,"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 class FixedDate extends Date{constructor(...args){super(...(args.length?args:[now.getTime()]));}static now(){return now.getTime();}}
 let current=structuredClone(row),writes=0,arrivals=0,release;
 const gate=new Promise(resolve=>{release=resolve;});
 const endpoint=runInNewContext(source+"\nGET",{
  NextResponse:{json:(body,init)=>new Response(JSON.stringify(body),init)},
  process:{env:{CRON_SECRET:"fixture-only"}},Date:FixedDate,chatSectors,nextQuoteFollowUp,appendQuoteFollowUp,
  supabaseRest:async()=>Response.json([{id:company}]),resolveTenantDb:async()=>({url:"http://localhost.invalid",key:"fixture",dedicated:true}),tenantHeaders:()=>({}),
  databaseFetch:async()=>Response.json([{payload:state()}]),listFullVisibleChats:async()=>({items:[current],hasMore:false}),
  changeChat:async(_company,_phone,transform)=>{
   for(let attempt=0;attempt<3;attempt++){
    const prior=current;
    const proposed=transform(prior);
    if(!proposed)return{changed:false};
    if(attempt===0){if(++arrivals===2)release();await gate;}
    if(current.revision!==prior.revision)continue;
    current={...proposed,revision:prior.revision+1};writes++;return{changed:true};
   }
   throw new Error("conflito");
  }
 });
 const req=new Request("http://localhost.invalid/test",{headers:{authorization:"Bearer fixture-only"}});
 const denied=await endpoint(new Request("http://localhost.invalid/test"));
 assert.equal(denied.status,401);
 const result=await Promise.all([endpoint(req),endpoint(req)]).then(responses=>Promise.all(responses.map(response=>response.json())));
 assert.equal(writes,1);assert.equal(result.reduce((sum,row)=>sum+row.tasksCreated,0),1);
 const finished={...current,followUpTask:{id:"substituida",status:"Concluída"},messages:[]};
 current=finished;
 assert.equal((await (await endpoint(req)).json()).tasksCreated,0);
 assert.equal(writes,1);
});

test("a tentativa otimista não sobrescreve tarefa manual nem conclui com contexto comercial antigo",()=>{
 const manual={id:"manual",status:"Pendente",note:"Já assumida pela equipe"};
 assert.equal(append({...row,followUpTask:manual}),null);
 assert.equal(append(row,state({status:"Aprovado"})),null);
 assert.equal(append(row,state({updatedAt:"2026-12-16T22:58:00Z"})),null);
 assert.equal(append({...row,messages:[inbound("2026-12-18T12:00:00Z")]}),null);
});
