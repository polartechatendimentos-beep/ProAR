import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {createHash,randomUUID} from "node:crypto";
import {DOCUMENT_CATEGORIES} from "../lib/bidding-documents.ts";
import {EXTRA_ATESTADOS_LIMIT,isEvidencePage,requirementDocumentIds,reviewRequirementEvidence} from "../lib/bidding-requirement-review.ts";
const route=stripTypeScriptTypes(await readFile(new URL("../app/api/bidding-requirements/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
const documentId="5fa7e1ea-a8a1-41ae-8fda-dd6e6c9939aa";
const req={id:"1fa7e1ea-a8a1-41ae-8fda-dd6e6c9939aa",category:"CND Federal",description:"Certidão de tributos federais",threshold:"",unit:"",documentId,sourcePage:8,sourceQuote:"Certidão federal válida.",evidencePage:1,evidenceQuote:"Certidão de regularidade fictícia.",evidenceRevision:4};
const doc={id:documentId,tenderId:"t1",category:"CND Federal",review:"approved",uploaded:true,noExpiry:true,validUntil:"",_revision:4};
const record={companyId:"A",tenderId:"t1",_revision:7,requirements:[req],approval:{status:"pending",submittedBy:"analista"}};
function setup({previous=record,document=doc,extraDocument=null,actor="gestor",permit=()=>true}={}){
 const writes=[];
 const handler=runInNewContext(route+"\nPOST",{
  NextResponse:{json:(body,{status=200}={})=>({body,status})},
  procurementAccess:()=>({ok:true,session:{username:actor}}),hasPermission:(_s,permission)=>permit(permission),
  routeContext:async()=>({company:"A",state:{},db:{url:"readable-fixture"}}),
  routeRest:async(_db,_path,init)=>{if(init?.method==="PATCH"){writes.push(JSON.parse(init.body).payload);return {ok:true,json:async()=>[{}]};}return {ok:true,json:async()=>previous?[{payload:previous}]:[]};},
  PRIMARY_DATABASE_URL:"other",loadBiddingDocument:async(_db,company,id)=>{assert.equal(company,"A");return id===documentId?document:extraDocument?.id===id?extraDocument:null;},
  biddingTenderOptions:()=>[{id:"t1"}],DOCUMENT_CATEGORIES,createHash,randomUUID,EXTRA_ATESTADOS_LIMIT,isEvidencePage,requirementDocumentIds,reviewRequirementEvidence,
 });
 return {writes,run:body=>handler({headers:new Headers({origin:"https://example.test"}),nextUrl:new URL("https://example.test/api/bidding-requirements"),text:async()=>JSON.stringify({tenderId:"t1",expectedRevision:7,...body})})};
}
test("stores separate references but does not approve on save",async()=>{
 const api=setup();const r=await api.run({requirements:[req]});assert.equal(r.status,200);
 assert.equal(api.writes[0].requirements[0].sourcePage,8);assert.equal(api.writes[0].requirements[0].evidencePage,1);assert.equal(api.writes[0].approval,undefined);
 const invalid=setup();assert.equal((await invalid.run({requirements:[{...req,evidencePage:-1}]})).status,422);assert.equal(invalid.writes.length,0);
});
test("submission and approval both reject outdated evidence or missing citations",async()=>{
 for(const action of [{action:"submit"},{action:"decision",decision:"approved",note:"Verificação gerencial fictícia."}]){
  for(const input of [{document:{...doc,_revision:5}},{previous:{...record,requirements:[{...req,sourceQuote:""}]}},{document:{...doc,tenderId:"other"}},{document:null}]){
   const api=setup(input);const r=await api.run(action);assert.equal(r.status,422);assert.match(r.body.error,/Exigência 1/);assert.equal(api.writes.length,0);
  }
 }
});
test("unchanged second-person permission and explicit decision are required",async()=>{
 const action={action:"decision",decision:"approved",note:"Verificação gerencial fictícia."};
 const self=setup({actor:"analista"});assert.equal((await self.run(action)).status,403);assert.equal(self.writes.length,0);
 const noPermission=setup({permit:p=>p==="licitacoes.editar"});assert.equal((await noPermission.run(action)).status,403);assert.equal(noPermission.writes.length,0);
 const ok=setup();assert.equal((await ok.run(action)).status,200);assert.equal(ok.writes[0].approval.status,"approved");
});
test("vincula cada documento na empresa e revalida a soma antes de enviar e aprovar",async()=>{
 const extraId="7fa7e1ea-a8a1-41ae-8fda-dd6e6c9939aa";
 const technicalEvidence={issuer:"Cliente fictício",service:"Eletrocalha",quantity:"50",unit:"m",startDate:"2025-01-01",endDate:"2025-02-01",professionalRecord:"CAT teste"};
 const main={...doc,category:"Atestado técnico",sha256:"hash-a"};
 const extra={...main,id:extraId,sha256:"hash-b"};
 const combined={...req,description:"100 m de eletrocalha",threshold:"100",unit:"m",category:"Atestado técnico",technicalEvidence,workKey:"Obra ABC",sumRule:{page:1,quote:"Aceita somar."},additionalEvidence:[{documentId:extraId,workKey:"Obra XYZ",technicalEvidence,evidencePage:2,evidenceQuote:"Obra XYZ: 50 m.",evidenceRevision:4}]};
 const unknown=setup({document:main});
 assert.equal((await unknown.run({requirements:[combined]})).status,422);
 const linked=setup({document:main,extraDocument:extra});
 assert.equal((await linked.run({requirements:[combined]})).status,200);
 assert.equal(linked.writes[0].requirements[0].additionalEvidence[0].documentId,extraId);
 for(const action of [{action:"submit"},{action:"decision",decision:"approved",note:"Revisão gerencial de teste."}]){
  const previous={...record,requirements:[combined]};
  const stale=setup({previous,document:main,extraDocument:{...extra,_revision:5}});
  assert.equal((await stale.run(action)).status,422);
  assert.equal(stale.writes.length,0);
  const verified=setup({previous,document:main,extraDocument:extra});
  assert.equal((await verified.run(action)).status,200);
 }
});
