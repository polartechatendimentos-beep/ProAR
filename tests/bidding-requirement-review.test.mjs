import test from "node:test";
import assert from "node:assert/strict";
import { reviewBiddingRequirement, isEvidencePage } from "../lib/bidding-requirement-review.ts";

const today="2026-11-30";
const doc={id:"d1",tenderId:"T1",uploaded:true,review:"approved",validUntil:today,category:"Atestado técnico",_revision:3,noExpiry:false};
const req={id:"r1",category:"Atestado técnico",description:"Atestado de manutenção de VRF",threshold:"10,5",unit:"TR",documentId:"d1",sourcePage:12,sourceQuote:"Comprovar 10,5 TR de VRF.",evidencePage:2,evidenceQuote:"Manutenção de VRF de 126000 BTU/h.",evidenceRevision:3,technicalEvidence:{issuer:"Cliente de teste",service:"Manutenção",quantity:"126000",unit:"BTU/h",startDate:"2025-01-01",endDate:"2026-01-01",professionalRecord:"CAT sintética"}};
const check=(r=req,d=doc)=>reviewBiddingRequirement(r,d,"T1",today);
test("separate page and quotation references are required for the notice and its evidence",()=>{
 assert.deepEqual(check().pending,[]);
 for(const patch of [{sourcePage:undefined},{sourcePage:-1},{sourceQuote:""},{evidencePage:undefined},{evidenceQuote:""},{evidenceRevision:undefined}]) assert.ok(check({...req,...patch}).pending.length>0);
 for(const page of [0,-2,10001,"2",1.2,NaN]) assert.equal(isEvidencePage(page),false);
});
test("document review, revision, category, tender and expiration cannot be bypassed",()=>{
 for(const patch of [{_revision:4},{review:"received"},{review:"rejected"},{uploaded:false},{validUntil:"2026-11-29"},{validUntil:""},{category:"Outros"},{tenderId:"T2"},{id:"d2"}]) assert.ok(check(req,{...doc,...patch}).pending.length>0);
 assert.deepEqual(check(req,{...doc,tenderId:""}).pending,[]);
});
test("126000 BTU/h compares with 10.5 TR and a shortfall is not rounded up",()=>{
 assert.match(check().quantitySummary,/10,5 TR/);
 assert.match(check({...req,technicalEvidence:{...req.technicalEvidence,quantity:"125999"}}).pending.join(" "),/menor que o mínimo/);
 assert.match(check({...req,technicalEvidence:{...req.technicalEvidence,unit:"BTU"}}).pending.join(" "),/não é comparável/);
 assert.match(check({...req,threshold:"10.500"}).pending.join(" "),/separador de milhar/);
});
test("split, unproven technology and expressly excluded VRF do not satisfy a VRF reference",()=>{
 for(const evidenceQuote of ["Manutenção de splits.","Serviços no local.","Split sem VRF.","Não inclui sistemas VRF."]) assert.match(check({...req,evidenceQuote}).pending.join(" "),/Split sozinho não comprova VRF/);
});
test("invalid calendar dates and nonnumeric quantities remain pending",()=>{
 for(const technicalEvidence of [{startDate:"2025-02-30"},{endDate:"2022-01-01"},{quantity:"1e9"},{quantity:""},{quantity:"0"},{professionalRecord:""}])assert.ok(check({...req,technicalEvidence:{...req.technicalEvidence,...technicalEvidence}}).pending.length>0);
});
