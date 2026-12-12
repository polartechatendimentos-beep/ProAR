import test from "node:test";
import assert from "node:assert/strict";
import {requirementKinds,triageRequirements,technicalCapacityReview} from "../lib/procurement/qualification-triage.ts";
const records=[
{id:"1",name:"Federal atual",procurement:{type:"certificate",kind:"Federal",conclusion:"regular",verifiedAt:"2026-12-01",expiresAt:"2027-01-01"}},
{id:"2",name:"FGTS vencido",procurement:{type:"certificate",kind:"FGTS",conclusion:"regular",verifiedAt:"2026-10-01",expiresAt:"2026-12-01"}},
{id:"3",name:"Atestado A",procurement:{type:"attestation",equipmentType:"Split",capacityBtu:18000,responsibilityDocument:"TRT A"}},
{id:"4",name:"Atestado B",procurement:{type:"attestation",equipmentType:"Split",capacityBtu:12000,responsibilityDocument:"TRT B"}},
{id:"5",name:"Atestado inativo",status:"Inativo",procurement:{type:"attestation",equipmentType:"Split",capacityBtu:99999,responsibilityDocument:"TRT C"}}
];
const req=requirement=>({requirement,status:"atende",page:12,excerpt:requirement});
test("triagem combinada mantém exigências não verificadas em revisão",()=>{
 assert.deepEqual(requirementKinds("Certidão Federal, FGTS e balanço patrimonial").sort(),["FGTS","Federal","Revisão manual"].sort());
 const rows=triageRequirements([req("Certidão Federal, FGTS e balanço patrimonial")],records,"2026-12-12");
 assert.equal(rows.find(r=>r.kind==="Federal").state,"Certidão cadastrada regular");
 assert.equal(rows.find(r=>r.kind==="FGTS").state,"Vencida");
 assert.equal(rows.find(r=>r.kind==="Revisão manual").state,"Revisão manual");
 assert.ok(rows.every(r=>r.reviewRequired));
});
test("capacidade de atestados não soma sem autorização",()=>{
 assert.equal(technicalCapacityReview(records,24000,"Split",false).meets,false);
 const summed=technicalCapacityReview(records,24000,"Split",true);
 assert.equal(summed.capacityBtu,30000);
 assert.equal(summed.meets,true);
 assert.equal(summed.requiresReview,true);
 assert.equal(technicalCapacityReview(records,24000,"VRF",true).meets,false);
});
test("certidão restritiva não é encoberta por registro regular",()=>{
 const extra={id:"6",name:"Restrição",procurement:{type:"certificate",kind:"Federal",conclusion:"restrictive",verifiedAt:"2026-12-01",expiresAt:"2027-01-01"}};
 const row=triageRequirements([req("Certidão Federal")],[...records,extra],"2026-12-12")[0];
 assert.equal(row.state,"Restritiva");
});
