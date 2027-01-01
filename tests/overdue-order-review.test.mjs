import test from "node:test";
import assert from "node:assert/strict";
import {overdueReviewEvidence,overdueReviewSnapshot,prepareOverdueWait} from "../lib/overdue-order-review.ts";
const now=new Date("2027-01-01T15:00:00Z");
const order={id:"OS-1",client:"CLIENTE FICTÍCIO",customerId:"C1",service:"Higienização",date:"2026-12-28",time:"09:00",tech:"TÉCNICO FICTÍCIO",address:"Rua Fictícia",status:"Agendada"};
const request=(rows=[order],extra={})=>({rows:rows.map(row=>({id:row.id,snapshot:overdueReviewSnapshot(row)})),reason:"Cliente informou que retornará para combinar nova visita.",confirmed:true,...extra});
test("revisão distingue sinais de execução de dados faltantes sem presumir realização",()=>{
 assert.equal(overdueReviewEvidence(order).category,"Conferir agendamento");
 assert.equal(overdueReviewEvidence({...order,checkInAt:"2026-12-28T12:00:00Z"}).category,"Conferir execução");
 assert.equal(overdueReviewEvidence({...order,checkOutAt:"2026-12-28T13:00:00Z",status:"Agendada"}).canWait,false);
 assert.equal(overdueReviewEvidence({...order,tech:"A definir"}).category,"Dados incompletos");
 assert.equal(overdueReviewEvidence({...order,certameId:"C1"}).canWait,false);
});
test("lote exige confirmação expressa e motivo e só prepara espera sem modificar valor, data, técnico ou original",()=>{
 assert.equal(prepareOverdueWait([order],request([order],{confirmed:false}),now).ok,false);
 assert.equal(prepareOverdueWait([order],request([order],{reason:"oi"}),now).ok,false);
 const other={...order,id:"OS-2",total:500};
 const result=prepareOverdueWait([order,other],request([order,other]),now);
 assert.equal(result.ok,true);
 assert.deepEqual(result.changed[1],{...other,status:"Aguardando retorno",changeReason:request().reason});
 assert.equal(order.status,"Agendada");
});
test("lote inteiro bloqueado com registro alterado, duplicado, já atendido ou sem evidência de elegibilidade",()=>{
 const other={...order,id:"OS-2"};
 for(const changed of [{...other,tech:"Outro"},{...other,status:"Concluída"},{...other,date:"2027-01-02"},{...other,checkInAt:"2026-12-28T12:00:00Z"}])assert.equal(prepareOverdueWait([order,changed],request([order,other]),now).ok,false);
 assert.equal(prepareOverdueWait([order,order],request(),now).ok,false);
 assert.equal(prepareOverdueWait([order],request([order,order]),now).ok,false);
});
