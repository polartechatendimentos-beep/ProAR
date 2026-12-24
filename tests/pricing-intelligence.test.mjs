import test from "node:test";import assert from "node:assert/strict";
import {tenderLot,commercialPriceReview,profitabilityByLink} from "../lib/pricing-intelligence.ts";
import {currentCostRates,validCostRate,COST_RATE_MODULE} from "../lib/company-cost-rates.ts";
import {projectOperationalState,mergeOperationalView} from "../lib/state-access.ts";
import {snapshotOrderCost,orderCostEvidence} from "../lib/order-cost-evidence.ts";
import {resolveBudgetUnitPrice,normalizeBudgetPriceTable} from "../lib/pdv-price-tables.ts";
const expense={visits:2,kmRoundTrip:100,costPerKm:1,tollsPerVisit:10,people:2,nights:2,hotelPerPerson:100,days:2,mealsPerPersonDay:50,otherFixed:30};
const scenario={tax:10,fees:0,risk:0,margin:10,bid:1000};
test("multi-item tender totals shared trips and lodging once and blocks incomplete estimate",()=>{
 const rows=[{id:"a",label:"Higienização",quantity:2,material:20,labor:30,other:0,referenceUnit:500},{id:"b",label:"Instalação",quantity:1,material:100,labor:50,other:0,referenceUnit:1000}];
 const r=tenderLot(rows,expense,scenario);
 assert.equal(r.travel,220);assert.equal(r.hospitality,600);assert.equal(r.total,1100);assert.equal(r.minimum,1222.23);assert.equal(r.target,1375);assert.equal(r.belowMinimum,true);assert.equal(r.maximumDiscount,38.8885);
 const invalid=tenderLot([{...rows[0],labor:null}],expense,scenario);assert.equal(invalid.complete,false);assert.equal(invalid.minimum,null);
 assert.throws(()=>tenderLot([rows[0],rows[0]],expense,scenario));
});
test("price table and material drift use explicit saved data and do not reprice",()=>{
 const item={id:"s",name:"Serviço",value:150,cost:100,costTaxPercent:0,costCardFeePercent:0,costExpensePercent:0,costMarginPercent:20,tablePrices:{PMOC:90},technicalSheet:[{productId:"m",quantityPerUnit:1}],costLines:[{id:"sheet:m",label:"Material",quantity:1,unitCost:100,category:"material"}]};
 const r=commercialPriceReview(item,[{id:"m",name:"Material",cost:120}]);assert.equal(r.increases.length,1);assert.equal(r.tables[1].state,"below-cost");assert.equal(r.maxDiscount,33.33);
 assert.equal(resolveBudgetUnitPrice(item,"PMOC").price,90);assert.equal(resolveBudgetUnitPrice(item,"Licitação").price,150);assert.equal(normalizeBudgetPriceTable("desconhecida"),"Padrão");assert.equal(item.value,150);
});
test("only effective company rates are selected; malformed values rejected and technician scope protected",()=>{
 const make=(id,date,value)=>({id:"RATE-"+id,name:"Equipe",category:"Hora técnica",value,date,createdAt:"2026-12-01T00:00:00Z",status:"Ativo"});
 const rows=[make("a","2026-12-01",40),make("b","2026-12-20",50),make("c","2027-01-01",60)];
 assert.equal(currentCostRates(rows,"2026-12-24")[0].value,50);assert.equal(validCostRate(make("x","2026-02-30",50)),false);
 const state={moduleRecords:{[COST_RATE_MODULE]:rows},customers:[],serviceOrders:[]};
 const technician={username:"tecnico",role:"Técnico",permissions:["financeiro.visualizar"]};
 assert.equal(projectOperationalState(state,technician,()=>true).moduleRecords[COST_RATE_MODULE],undefined);
 assert.deepEqual(mergeOperationalView(state,{moduleRecords:{[COST_RATE_MODULE]:[]}},technician,()=>true).moduleRecords[COST_RATE_MODULE],rows);
});
test("frozen OS estimate remains distinct from present catalog and aggregates only complete linked costs",()=>{
 const order={id:"a",status:"Concluída",customerId:"c",client:"Cliente",total:200,materialCost:20,laborCost:50,travelCost:10,otherCosts:0,commission:0,catalogItems:[{id:"s",kind:"Serviço",quantity:2}]};
 const catalog=[{id:"s",kind:"Serviço",cost:30}];const snapshot=snapshotOrderCost(order,catalog,"2026-12-01T00:00:00Z");
 const changed=[{id:"s",kind:"Serviço",cost:40}];const complete={...order,plannedCostSnapshot:snapshot};const e=orderCostEvidence(complete,changed,[]);
 assert.equal(e.originalEstimate,60);assert.equal(e.plannedReference,80);assert.equal(e.variance,20);
 const group=profitabilityByLink([complete,{...order,id:"b",laborCost:undefined},{...order,id:"z",customerId:undefined}],changed,[],"customerId");
 assert.equal(group.unlinked,1);assert.equal(group.groups[0].complete,1);assert.equal(group.groups[0].count,2);assert.equal(group.groups[0].result,120);
});
