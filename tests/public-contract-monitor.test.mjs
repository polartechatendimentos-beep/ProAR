import test from "node:test";import assert from "node:assert/strict";
import {contractPortfolioMonitor,contractReviewError} from "../lib/public-contract-monitor.ts";
import {prepareOperationalState} from "../lib/operational-ledger.ts";
const today="2026-12-24";
const move=(id,type,r,e,c=0)=>({id,type,certameId:"C",itemId:"I",serviceOrderId:"O",reservedDelta:r,executedDelta:e,cancelledDelta:c});
const item={id:"I",certameId:"C",description:"Higienização",unit:"UN",contractedQuantity:10,unitValue:100,movements:[move("R","Reserva",5,0),move("E","Execução",-3,3)]};
const contract={id:"C",name:"Contrato 1",client:"Prefeitura",status:"Em vigência",date:"2026-01-01",endDate:"2027-01-15",value:1000,certameItems:[item],contractAdjustmentReviewDate:"2027-01-01",contractAdjustmentReference:"Cláusula 12"};
const order={id:"O",certameId:"C",status:"Concluída",contractItems:[{certameItemId:"I",quantity:3,unitValue:100,executionMovementId:"E"}]};
const commitment={id:"EMP1",certameId:"C",status:"Pronto para faturar",value:250,empenhoAllocations:[{id:"A",empenhoId:"EMP1",serviceOrderId:"O",certameItemId:"I",amount:200}]};
const calc=(contracts=[contract],commitments=[commitment],orders=[order])=>contractPortfolioMonitor(contracts,commitments,orders,today);
test("separa saldo contratual, empenho e execução ainda não empenhada com rastreio",()=>{
 const r=calc().rows[0];assert.equal(r.contracted,100000);assert.equal(r.available,50000);assert.equal(r.reserved,20000);assert.equal(r.executed,30000);
 assert.equal(r.face,25000);assert.equal(r.allocated,20000);assert.equal(r.unallocated,5000);assert.equal(r.awaiting,10000);assert.equal(r.ready,20000);assert.equal(r.billed,0);assert.equal(r.received,0);assert.equal(r.needsReview,false);
 assert.equal(r.until,22);assert.equal(r.reviewDays,8);assert.equal(r.dateAlert,true);
});
test("alocação conflitante, duplicada ou execução sem vínculo nunca gera previsão falsa",()=>{
 for(const [commitments,orders] of [[[commitment,{...commitment,id:"EMP2",empenhoAllocations:[{...commitment.empenhoAllocations[0],id:"B",empenhoId:"EMP2"}]}],[order]],[[{...commitment,empenhoAllocations:[{...commitment.empenhoAllocations[0],certameItemId:"OUTRO"}]}],[order]],[[commitment],[{...order,certameId:"OUTRO"}]]]){
  const r=calc([contract],commitments,orders).rows[0];assert.equal(r.ready,null);assert.equal(r.awaiting,null);assert.equal(r.needsReview,true);
 }
 const cancelled=calc([contract],[{...commitment,status:"Cancelado"}]).rows[0];assert.equal(cancelled.awaiting,30000);assert.equal(cancelled.ready,0);
});
test("saldo de histórico duplicado/inválido é a conferir e não zero",()=>{
 const duplicates=calc([{...contract,certameItems:[{...item,movements:[...item.movements,item.movements[0]]}]}]).rows[0];assert.equal(duplicates.available,null);
 const malformed=calc([{...contract,certameItems:[{...item,movements:[move("R","Reserva",-1,0)]}]}]).rows[0];assert.equal(malformed.executed,null);
 const missing=calc([{...contract,certameItems:[{...item,movements:[]}]}],[],[order]).rows[0];assert.equal(missing.awaiting,null);
});
test("vigência civil, revisão informada e contratos suspensos não viram autorização automática",()=>{
 assert.equal(contractReviewError(contract),null);assert.ok(contractReviewError({...contract,contractAdjustmentReviewDate:"2026-02-30"}));assert.ok(contractReviewError({...contract,contractAdjustmentReference:""}));assert.ok(contractReviewError({...contract,contractAdjustmentReviewDate:"2027-02-01"}));assert.equal(contractReviewError({}),null);
 assert.equal(calc([{...contract,status:"Suspenso"}]).rows[0].dateAlert,false);
 assert.equal(calc([{...contract,endDate:"2026-12-23",contractAdjustmentReviewDate:"",contractAdjustmentReference:""}]).rows[0].status,"Prazo final passado");
});
test("servidor recusa data de reajuste incoerente sem alterar preços nem interferir em cadastro legado",()=>{
 const actor={username:"teste",can:()=>true},before={customers:[],serviceOrders:[],moduleRecords:{Certames:[]}},state=(r)=>({customers:[],serviceOrders:[],moduleRecords:{Certames:[r]}});
 assert.throws(()=>prepareOperationalState(before,state({...contract,contractAdjustmentReviewDate:"2027-05-01"}),actor,"2026-12-24T12:00:00Z"),/revisão/);
 const saved=prepareOperationalState(before,state(contract),actor,"2026-12-24T12:00:00Z");assert.equal(saved.moduleRecords.Certames[0].value,1000);assert.equal(saved.moduleRecords.Certames[0].contractAdjustmentReviewDate,"2027-01-01");
});
