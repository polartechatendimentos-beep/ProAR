import test from "node:test";
import assert from "node:assert/strict";
import {resendPendingOrders,automaticRetryDue,orderRetryDelay,maxAutomaticOrderAttempts} from "../lib/mobile-order-resync.ts";
import {orderSubmissionFailure,queueOrderSubmission} from "../lib/mobile-order-submission.ts";

const draft=(orderId,action="save",extra={})=>({version:1,report:"",diagnosis:"",checklist:{},equipmentIds:[],before:"",after:"",signature:"",signerName:"",savedAt:1,
 pendingSubmission:{...queueOrderSubmission({requestId:`req-${orderId}-0001`,action,orderId,expectedVersion:1},1),...extra}});
function harness(drafts,responses){
 const store=new Map(drafts.map(d=>[d.pendingSubmission.command.orderId,d])),posted=[];
 return {store,posted,deps:{list:async()=>[...store.values()],save:async(id,d)=>{store.set(id,d);},clear:async id=>{store.delete(id);},
  post:async command=>{posted.push(command);const r=responses.shift();if(r instanceof Error)throw r;return r;},now:()=>100000,online:()=>true}};
}

test("reenvio após reconexão usa o mesmo comando e limpa somente o confirmado",async()=>{
 const h=harness([draft("O1"),draft("O2","request-review")],[{ok:true,status:200,body:{saved:true,orderId:"O1"}},{ok:true,status:200,body:{saved:true,orderId:"O2",reviewStatus:"pending"}}]);
 const r=await resendPendingOrders(h.deps,{requiresJourney:true});
 assert.deepEqual(r.confirmed,["O1","O2"]);
 assert.equal(h.store.size,0);
 assert.equal(h.posted[0].requestId,"req-O1-0001");
});

test("falha de rede preserva o envio, conta tentativa e interrompe o ciclo",async()=>{
 const h=harness([draft("O1"),draft("O2")],[new Error("offline")]);
 const r=await resendPendingOrders(h.deps,{requiresJourney:false});
 assert.deepEqual(r.failed,["O1"]);assert.equal(h.posted.length,1);
 const kept=h.store.get("O1").pendingSubmission;
 assert.equal(kept.attempts,1);assert.ok(kept.sentAt);assert.equal(kept.blocked,false);
 assert.equal(automaticRetryDue(kept,100000,false),false);
 assert.equal(automaticRetryDue(kept,100000+orderRetryDelay(1),false),true);
});

test("recusa do servidor bloqueia o reenvio automático; recibo genérico não confirma revisão",async()=>{
 const h=harness([draft("O1"),draft("O2","request-review")],[{ok:false,status:409,body:{error:"Esta OS foi alterada."}},{ok:true,status:200,body:{saved:true,orderId:"O2"}}]);
 const r=await resendPendingOrders(h.deps,{requiresJourney:false});
 assert.deepEqual(r.blocked,["O1"]);assert.deepEqual(r.failed,["O2"]);
 assert.equal(h.store.get("O1").pendingSubmission.blocked,true);
 assert.equal(automaticRetryDue(h.store.get("O1").pendingSubmission,10**12,false),false);
});

test("início e conclusão nunca transmitidos aguardam GPS na tela da OS; OS aberta fica com o editor",async()=>{
 const h=harness([draft("O1","finish"),draft("O2","start",{sentAt:5}),draft("O3")],[{ok:true,status:200,body:{saved:true,orderId:"O2"}}]);
 const r=await resendPendingOrders(h.deps,{requiresJourney:true,excludeOrderId:"O3"});
 assert.deepEqual(r.skipped.sort(),["O1","O3"]);assert.deepEqual(r.confirmed,["O2"]);
});

test("limite de tentativas automáticas",()=>{
 let p=queueOrderSubmission({requestId:"req-123456",action:"save",orderId:"O1",expectedVersion:1},1);
 for(let i=0;i<maxAutomaticOrderAttempts;i++)p=orderSubmissionFailure(p,"x",undefined,i);
 assert.equal(automaticRetryDue(p,10**12,false),false);
 assert.equal(orderRetryDelay(20),300000);
});
