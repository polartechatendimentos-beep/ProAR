import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { runInNewContext } from "node:vm";
import { validateFiscalPayload } from "../lib/fiscal-validation.ts";

const source=stripTypeScriptTypes(await readFile(new URL("../app/api/nfse/issue/route.ts",import.meta.url),"utf8"))
 .replace(/^import .*;$/gm,"").replace(/^export /gm,"");
const approved={status:"Autorizada",number:"123456"};
const fixture={
 serviceOrderId:"OS-FICTICIA",
 customer:{name:"Cliente teste",document:"12.345.678/0001-90",address:"Rua fictícia, 1"},
 service:{description:"Serviço fictício",value:123},
 nfse:{provider:"SEFIN Nacional",environment:"Homologação",municipalityCode:"3530300",serviceCode:"01.01"},
};

function route({mockProvider=approved,permission=true}={}){
 let outbound=[];
 const invoke=runInNewContext(source+"\nPOST",{
   NextResponse:{json:(body,init={})=>({body,status:init.status??200})},
   requirePermission:(_request,expected)=>{
    assert.equal(expected,"fiscal.emitir");
    return permission?{ok:true,session:{companyId:"empresa-fixture",username:"operador-fixture"}}:{ok:false,status:403,error:"Sem permissão."};
   },
   validateFiscalPayload,
   createHash,
   process:{env:{PROAR_SEFIN_NACIONAL_ADAPTER_URL:"https://fixture.invalid/never-network",PROAR_SEFIN_NACIONAL_ADAPTER_TOKEN:"fake-token"}},
   AbortSignal,
   fetch:async(url,request)=>{
    outbound.push({url,body:JSON.parse(request.body),headers:request.headers,method:request.method});
    return {ok:true,json:async()=>mockProvider};
   },
 });
 return {run:payload=>invoke({json:async()=>payload}),outbound};
}

test("rota NFS-e aceita código nacional do formulário e mantém o payload e a identidade do provedor",async()=>{
 const api=route();
 const res=await api.run(fixture);
 assert.equal(res.status,200);
 assert.equal(res.body.issued,true);
 assert.equal(api.outbound.length,1);
 const [sent]=api.outbound;
 assert.equal(sent.url,"https://fixture.invalid/never-network");
 assert.equal(sent.method,"POST");
 assert.deepEqual(sent.body.nfse,fixture.nfse);
 assert.deepEqual(sent.body.service,fixture.service);
 assert.equal(sent.body.companyId,"empresa-fixture");
 assert.equal(sent.headers["Idempotency-Key"],sent.body.idempotencyKey);
});

test("código ausente ou somente no campo legado não passa; código IBGE inválido também não é enviado",async()=>{
 const api=route();
 const missing=await api.run({...fixture,nfse:{...fixture.nfse,serviceCode:" "}});
 assert.equal(missing.status,422);
 assert.equal(missing.body.validation.issues.find(issue=>issue.code==="SERVICE_CODE_REQUIRED")?.field,"service.serviceCode");
 const legacy=await api.run({...fixture,service:{...fixture.service,serviceCode:"01.01"},nfse:{...fixture.nfse,serviceCode:undefined}});
 assert.equal(legacy.status,422);
 const wrongMunicipality=await api.run({...fixture,nfse:{...fixture.nfse,municipalityCode:"123"}});
 assert.equal(wrongMunicipality.status,422);
 assert.match(wrongMunicipality.body.error,/IBGE/);
 assert.equal(api.outbound.length,0);
});

test("o contrato não transforma retorno em processamento em autorização, nem contorna permissão",async()=>{
 const pending=await route({mockProvider:{status:"Processando"}}).run(fixture);
 assert.equal(pending.status,202);
 assert.equal(pending.body.issued,false);
 const unauthorized=route({permission:false});
 assert.equal((await unauthorized.run(fixture)).status,403);
 assert.equal(unauthorized.outbound.length,0);
});
