import assert from "node:assert/strict";
import test from "node:test";
import {financeOverview,hybridBillingReadiness,financeAgingRange,agingRanges} from "../lib/automation-finance-overview.ts";
const today="2026-12-11";
const title={id:"F1",transactionType:"Receber",status:"Em aberto",value:100,settledValue:0,dueDate:today};
test("indicadores usam saldo residual, separam vencidos, hoje e sem data",()=>{
 const rows=[title,{...title,id:"F2",transactionType:"Pagar",status:"Paga parcialmente",value:80,settledValue:30,dueDate:"2026-12-10"},{...title,id:"F3",value:20,dueDate:"2026-02-30"},{...title,id:"F4",status:"Recebida",settledValue:100},{...title,id:"F5",status:"Cancelada"}];
 const before=structuredClone(rows),r=financeOverview(rows,today);
 assert.equal(r.receive.cents,12000);assert.equal(r.receive.dueTodayCents,10000);assert.equal(r.receive.undatedCents,2000);assert.equal(r.pay.overdueCents,5000);assert.equal(r.netOpenCents,7000);assert.equal(r.closed,1);assert.equal(r.cancelled,1);assert.equal(r.complete,true);assert.deepEqual(rows,before);
});
test("duplicados e inconsistências excluídos sem inventar valores",()=>{
 const r=financeOverview([title,title,{...title,id:"B",settledValue:110},{...title,id:"C",transactionType:"unknown"},{...title,id:"D",value:100.001},{...title,id:"E",status:"Recebida"}],today);
 assert.equal(r.excluded,6);assert.equal(r.receive.cents,0);assert.equal(r.complete,false);
 assert.throws(()=>financeOverview([], "2026-02-30"));
});
test("boleto consulta título único e saldo sem emissão",()=>{
 const rows=[{...title,status:"Recebida parcialmente",settledValue:25}];
 const r=hybridBillingReadiness(rows,"F1",today);
 assert.equal(r.amountCents,7500);assert.equal(r.issued,false);assert.equal(r.persisted,false);assert.equal(r.providerRequired,true);
 for(const patch of [{dueDate:"2026-12-10"},{dueDate:"2026-02-30"},{status:"Cancelada"},{transactionType:"Pagar"},{settledValue:100}])assert.throws(()=>hybridBillingReadiness([{...title,...patch}],"F1",today));
 assert.throws(()=>hybridBillingReadiness([title,title],"F1",today));
});

test("faixas de vencimento são exclusivas, com limites inclusivos e virada de ano",()=>{
 const base="2026-12-11";
 const offsets=[-91,-90,-31,-30,-1,0,1,7,8,30,31,90,91];
 const expected=["overdue_90_plus","overdue_31_90","overdue_31_90","overdue_1_30","overdue_1_30","today","next_7","next_7","next_8_30","next_8_30","next_31_90","next_31_90","next_90_plus"];
 offsets.forEach((days,i)=>assert.equal(financeAgingRange(new Date(Date.parse(base)+days*86400000).toISOString().slice(0,10),base),expected[i]));
 assert.equal(financeAgingRange("2026-02-30",base),"undated");
 assert.throws(()=>financeAgingRange(base,"2026-02-30"));
});
test("soma das faixas coincide com carteira residual e não inclui duplicados",()=>{
 const rows=[{...title,dueDate:"2026-09-01",settledValue:25,status:"Recebida parcialmente"},{...title,id:"F2",dueDate:"2027-01-05",value:200},{...title,id:"F3",transactionType:"Pagar",dueDate:"2026-12-12",value:80},{...title,id:"F4",dueDate:""},{...title,id:"dup"},{...title,id:"dup"}];
 const before=structuredClone(rows),r=financeOverview(rows,today);
 for(const b of [r.receive,r.pay]){
  assert.equal(agingRanges.reduce((n,k)=>n+b.aging[k].cents,0),b.cents);
  assert.equal(agingRanges.reduce((n,k)=>n+b.aging[k].count,0),b.count);
 }
 assert.equal(r.receive.aging.overdue_90_plus.cents,7500);
 assert.equal(r.receive.aging.next_8_30.cents,20000);
 assert.equal(r.pay.aging.next_7.cents,8000);
 assert.equal(r.receive.aging.undated.count,1);
 assert.equal(r.excluded,2);assert.deepEqual(rows,before);
});

test("agenda de 90 dias inclui hoje, exclui atrasados, sem data e dia 90",()=>{
 const date=n=>new Date(Date.parse(today)+n*86400000).toISOString().slice(0,10);
 const rows=[-1,0,6,7,29,30,89,90].map((n,i)=>({...title,id:"F-"+i,dueDate:date(n),value:10}));
 rows.push({...title,id:"P",transactionType:"Pagar",dueDate:date(6),value:20},{...title,id:"N",dueDate:""});
 const r=financeOverview(rows,today);
 assert.equal(r.calendar.length,90);assert.equal(r.calendar[0].date,today);assert.equal(r.calendar[89].date,date(89));
 assert.equal(r.calendar.reduce((s,d)=>s+d.receiveCents,0),6000);
 assert.equal(r.calendar.slice(0,7).reduce((s,d)=>s+d.receiveCents,0),2000);
 assert.equal(r.calendar[6].payCents,2000);
});
test("régua consultiva prioriza vencidos e limita retorno sem incluir títulos inelegíveis",()=>{
 const date=n=>new Date(Date.parse(today)+n*86400000).toISOString().slice(0,10);
 const rows=[4,3,0,-1,-7,-8,-30,-31].map((n,i)=>({...title,id:"F-"+i,dueDate:date(n)}));
 rows.push({...title,id:"P",transactionType:"Pagar"},{...title,id:"D"},{...title,id:"D"},{...title,id:"C",status:"Cancelada"});
 const before=structuredClone(rows),r=financeOverview(rows,today);
 assert.equal(r.collection.total,7);
 assert.deepEqual(r.collection.items.map(t=>t.stage),["late_31_plus","late_8_30","late_8_30","late_1_7","late_1_7","due_today","before_due"]);
 assert.deepEqual(rows,before);
 const many=financeOverview(Array.from({length:60},(_,i)=>({...title,id:"T-"+i})),today);
 assert.equal(many.collection.total,60);assert.equal(many.collection.items.length,50);
});

test("cenários nominais e de estresse por janela não confundem títulos com saldo ou caixa realizado",()=>{
 const date=n=>new Date(Date.parse(today)+n*86400000).toISOString().slice(0,10);
 const r=financeOverview([
  {...title,id:"A",value:12.35,settledValue:2.34,status:"Recebida parcialmente"},
  {...title,id:"B",transactionType:"Pagar",value:20.01,dueDate:date(6)},
  {...title,id:"C",transactionType:"Pagar",value:3.11,dueDate:date(-1)},
  {...title,id:"D",value:50,dueDate:date(-1)},
  {...title,id:"E",value:19.88,dueDate:date(30)},
  {...title,id:"F",value:1.25,dueDate:date(89)},
  {...title,id:"G",value:23.15,dueDate:date(90)},
  {...title,id:"H",value:2.50,dueDate:"2026-02-30"},
  {...title,id:"I",value:2.00,dueDate:undefined,date:date(30)},
  {...title,id:"J",status:"Cancelada",value:999}
 ],today);
 assert.equal(r.projection.source,"erp_open_titles");
 assert.equal(r.projection.openingBankBalanceIncluded,false);
 assert.equal(r.projection.fallbackDueDates,1);
 assert.deepEqual(r.projection.undated,{receivablesCents:250,payablesCents:0});
 assert.deepEqual(r.projection.overdue,{receivablesCents:5000,payablesCents:311});
 const [week,month,twoMonths,quarter]=r.projection.scenarios;
 assert.deepEqual(week,{days:7,from:today,to:date(6),scheduledReceiptsCents:1001,scheduledPaymentsCents:2001,nominalNetCents:-1000,stressNetCents:-2312});
 assert.equal(month.scheduledReceiptsCents,1001);
 assert.equal(twoMonths.scheduledReceiptsCents,3189);
 assert.equal(quarter.scheduledReceiptsCents,3314);
 assert.equal(quarter.to,date(89));
});

test("cenário sem títulos ou pagamentos não devolve saldo, probabilidade ou menos zero",()=>{
 const r=financeOverview([],today);
 assert.ok(r.projection.scenarios.every(s=>s.nominalNetCents===0));
 assert.ok(r.projection.scenarios.every(s=>Object.is(s.stressNetCents,0)));
});

test("a pré-conferência de parcela não trata data do registro como vencimento",()=>{
 const legacy={...title,dueDate:undefined,date:"2026-12-13"};
 assert.equal(financeOverview([legacy],today).projection.fallbackDueDates,1);
 assert.throws(()=>hybridBillingReadiness([legacy],"F1",today),/vencimento/);
 assert.equal(hybridBillingReadiness([{...legacy,dueDate:"2026-12-20"}],"F1",today).dueDate,"2026-12-20");
});
