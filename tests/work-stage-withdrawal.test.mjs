import test from "node:test";
import assert from "node:assert/strict";
import {emptyWorkMaterialPlanning} from "../lib/work-material-estimate.ts";
import {prepareWorkStageWithdrawal,workStageWithdrawalKey} from "../lib/work-stage-withdrawal.ts";
import {inspectWorkLocatedStock} from "../lib/work-located-stock.ts";
import {workStageCandidates} from "../lib/work-stage-consumption.ts";
const now="2026-12-26T17:00:00Z",company="tenant-a",workId="work-a";
const plan={...emptyWorkMaterialPlanning(),quantitiesConfirmed:true,inventoryLocationId:"loc",remainingExhaustPipeHouses:1,exhaustPipeMetersPerHouse:6,exhaustPipePriceMeter:10,materialCoverage:{exhaustPipe:{reserved:0,incoming:0,catalogProductId:"pipe"}}};
const project={id:workId,blocks:[{block:"A",houses:1}],materialPlanning:plan};
const transition={id:"event1",previousStatus:"AG. TUBULAÇÃO FORÇADA",status:"AG. ACABAMENTO EXAUSTÃO",createdAt:now};
const house={id:"A-01",block:"A",lot:1,status:transition.status,history:[transition]};
const map={houses:[house]};
const body={unitId:"A-01",stageId:"tubulacao",eventId:"event1",actual:{exhaustPipe:5.5},note:"Consumo conferido",previousConsumptionChecked:true};
const actor={username:"gestor",can:()=>true};
const works=[{id:"loc",name:"Reserva"}],products=[{id:"pipe",name:"TUBO",kind:"Produto",unitOfMeasure:"m",stockCurrent:10,status:"Ativo"}];
const book=[{id:"OPEN-STOCK-pipe",productId:"pipe",quantity:10,kind:"Abertura"},{id:"transfer",productId:"pipe",kind:"Transferência",quantity:0,transferQuantity:10,sourceType:"Estoque central",destinationType:"Obra",destinationId:"loc"}];
const state={_companyId:company,customers:[],serviceOrders:[],moduleRecords:{Produtos:products,Obras:works,"Livro de estoque":book,Estoque:[]}};
const post=(st=state,b=body,act=actor,p=project,m=map)=>prepareWorkStageWithdrawal(st,company,workId,p,m,b,act,now);
test("supervised withdrawal posts the actual quantity exactly once with traceable stage metadata and leaves input immutable",()=>{
 const result=post(),ledger=result.state.moduleRecords["Livro de estoque"],row=ledger.at(-1);
 assert.equal(result.movements.length,1);assert.equal(row.quantity,-5.5);assert.equal(row.workStageWithdrawalKey,workStageWithdrawalKey(company,workId,"A-01","tubulacao"));
 assert.equal(row.workEventId,"event1");assert.equal(row.workProjectId,workId);assert.equal(row.workUnitId,"A-01");assert.equal(row.workStageId,"tubulacao");
 assert.equal(inspectWorkLocatedStock(works,ledger,"loc","pipe").balance,4.5);
 assert.equal(result.state.moduleRecords.Produtos[0].stockCurrent,4.5);assert.equal(state.moduleRecords["Livro de estoque"].length,2);
 assert.throws(()=>post(result.state),/Já existe baixa/);
});
test("shortage, unproven location, explicit check and approval are required",()=>{
 assert.throws(()=>post(state,{...body,actual:{exhaustPipe:11}}),/saldo/);
 assert.throws(()=>post(state,{...body,previousConsumptionChecked:false}),/conferência/);
 assert.throws(()=>post(state,body,{username:"tecnico",can:p=>p!=="aprovacoes.aprovar"}),/permissão/);
 assert.throws(()=>post(state,{...body,actual:{exhaustPipe:1,pp:2}}),/saldo/);
 assert.throws(()=>post(state,body,actor,{...project,materialPlanning:{...plan,inventoryLocationId:"other"}}),/saldo/);
});
test("advance retains explicit earlier completion; reversal or skipped status cannot authorize a new posting",()=>{
 const advanced={...house,status:"AG. EXAUSTOR",history:[{id:"event2",previousStatus:transition.status,status:"AG. EXAUSTOR",createdAt:now},transition]};
 assert.ok(workStageCandidates(project,{houses:[advanced]}).some(c=>c.stageId==="tubulacao"&&c.eventId==="event1"));
 assert.equal(post(state,body,actor,project,{houses:[advanced]}).movements.length,1);
 const reopened={...house,status:"AG. TUBULAÇÃO FORÇADA",history:[{id:"event3",previousStatus:transition.status,status:"AG. TUBULAÇÃO FORÇADA",createdAt:now},transition]};
 assert.throws(()=>post(state,body,actor,project,{houses:[reopened]}),/transição/);
});
test("an unexpected legacy stock initialization prevents posting instead of introducing unrelated stock movement",()=>{
 const unsafe={...state,moduleRecords:{...state.moduleRecords,"Livro de estoque":book.slice(1)}};
 assert.throws(()=>post(unsafe),/conciliação/);
});
