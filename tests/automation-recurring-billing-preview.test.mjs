import test from "node:test";
import assert from "node:assert/strict";
import {previewRecurringBilling} from "../lib/automation-recurring-billing-preview.ts";
const input={reference:"PMOC-001",firstDue:"2027-01-31",endDate:"2027-12-31",amountCents:395000,intervalMonths:1,count:4};
test("preserva o dia contratado sem deslocamento cumulativo no fim do mês",()=>{
 const r=previewRecurringBilling(input);
 assert.deepEqual(r.rows.map(x=>x.dueDate),["2027-01-31","2027-02-28","2027-03-31","2027-04-30"]);
 assert.equal(r.totalCents,1580000);assert.equal(r.persisted,false);assert.equal(r.simulation,true);assert.equal(r.truncated,false);
});
test("respeita vigência, ano bissexto e periodicidade financeira",()=>{
 const r=previewRecurringBilling({...input,firstDue:"2028-01-31",endDate:"2028-05-30",intervalMonths:2,count:12});
 assert.deepEqual(r.rows.map(x=>x.dueDate),["2028-01-31","2028-03-31"]);assert.equal(r.truncated,true);
 assert.equal(previewRecurringBilling({...input,firstDue:"2028-01-31",endDate:"2028-02-29",count:2}).rows[1].dueDate,"2028-02-29");
 assert.deepEqual(previewRecurringBilling({...input,intervalMonths:3,count:3}).rows.map(x=>x.dueDate),["2027-01-31","2027-04-30","2027-07-31"]);
 assert.equal(previewRecurringBilling({...input,endDate:input.firstDue,count:12}).rows.length,1);
});
test("rejeita valores, datas, referências e frequências inválidos",()=>{
 for(const patch of [{reference:" "},{firstDue:"2027-02-30"},{endDate:"2026-12-31"},{amountCents:0},{amountCents:100.5},{amountCents:Infinity},{intervalMonths:4},{count:0},{count:13},{count:2.5}]){
  assert.throws(()=>previewRecurringBilling({...input,...patch}));
 }
});
