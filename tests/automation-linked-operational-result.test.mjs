import test from "node:test";
import assert from "node:assert/strict";
import {linkedOperationalResult} from "../lib/automation-linked-operational-result.ts";
const t={id:"T1",originKey:"os:1",transactionType:"Receber",status:"Em aberto",value:500,settledValue:0,competenceDate:"2026-12-01",serviceOrderId:"OS1"};
const from="2026-12-01",to="2026-12-31",orders=[{id:"OS1",certameId:"C1",serviceType:"Manutenção",pmoc:{hasPmoc:true}},{id:"OS2",serviceType:"Instalação"}],contracts=[{id:"C1"}];
test("agrupa apenas vínculos explícitos e mantém as mesmas bases nas quatro visões",()=>{
 const rows=[t,{...t,id:"T2",originKey:"pay:1",transactionType:"Pagar",value:200},{...t,id:"T3",originKey:"os:2",serviceOrderId:"OS2"},{...t,id:"T4",originKey:"manual:4",serviceOrderId:undefined,empenhoId:"C1"}];
 const before=structuredClone({rows,orders,contracts}),r=linkedOperationalResult(rows,orders,contracts,from,to);
 assert.equal(r.orders.linkedCount,3);assert.equal(r.contracts.linkedCount,2);assert.equal(r.contracts.unlinkedCount,2);assert.equal(r.contracts.unlinkedReceiveCents,100000);
 assert.equal(r.orders.rows.find(g=>g.category==="OS: OS1").netCents,30000);
 assert.equal(r.pmoc.rows.find(g=>g.category==="OS com PMOC declarado").netCents,30000);
 for(const v of [r.orders,r.contracts,r.serviceTypes,r.pmoc])assert.equal(v.total.netCents,130000);
 assert.equal(r.persisted,false);assert.equal(r.profitValidated,false);assert.deepEqual({rows,orders,contracts},before);
});
test("IDs duplicados e vínculos inexistentes não são atribuídos",()=>{
 const r=linkedOperationalResult([t,{...t,id:"T2",originKey:"os:2",serviceOrderId:"OS2"},{...t,id:"T3",originKey:"os:3",serviceOrderId:"OS3"}],[...orders,orders[0]],contracts,from,to);
 assert.equal(r.orders.linkedCount,1);assert.equal(r.contracts.linkedCount,0);assert.equal(r.orders.unlinkedCount,2);
 const d=linkedOperationalResult([t],orders,[...contracts,contracts[0]],from,to);
 assert.equal(d.orders.linkedCount,1);assert.equal(d.contracts.linkedCount,0);
 const invalid=linkedOperationalResult([t,t],orders,contracts,from,to);
 assert.equal(invalid.orders.linkedCount,0);assert.equal(invalid.orders.excluded,2);
});
test("cobertura preserva grupo sem vínculo mesmo fora dos 100 exibidos",()=>{
 const rows=Array.from({length:101},(_,i)=>({...t,id:"T"+i,originKey:"os:"+i,serviceOrderId:"OS"+i,value:500}));
 rows.push({...t,id:"N",originKey:"manual:n",serviceOrderId:undefined,value:1});
 const r=linkedOperationalResult(rows,rows.slice(0,101).map(v=>({id:v.serviceOrderId})),[],from,to);
 assert.equal(r.orders.rows.length,100);assert.equal(r.orders.groupCount,102);assert.equal(r.orders.linkedCount,101);assert.equal(r.orders.unlinkedCount,1);assert.equal(r.orders.unlinkedReceiveCents,100);
});
