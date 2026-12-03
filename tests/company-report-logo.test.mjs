import test from "node:test";
import assert from "node:assert/strict";
import {companyReportLogoFilter,parseCompanyReportLogo} from "../lib/company-report-logo.ts";
const png="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j4k8AAAAASUVORK5CYII=";
test("logomarca aponta exclusivamente para o identificador da sessão",()=>{
 assert.equal(companyReportLogoFilter("polartech-principal"),"slug=eq.polartech");
 assert.equal(companyReportLogoFilter("empresa-local"),"id=eq.empresa-local");
 assert.equal(companyReportLogoFilter("principal",{primaryId:"principal",primarySlug:"principal-teste"}),"slug=eq.principal-teste");
 assert.equal(companyReportLogoFilter("cliente&status=active"),null);
 assert.equal(companyReportLogoFilter(""),null);
});
test("logomarca gravável se limita a bytes de imagem incorporada",()=>{
 assert.equal(parseCompanyReportLogo(png),png);
 assert.equal(parseCompanyReportLogo(""),"");
 for(const value of [undefined,null,{},123,"https://example.test/logo.png","data:image/svg+xml;base64,PHN2Zy8+",png.replace("image/png","image/jpeg"),"data:image/png;base64,"+"A".repeat(2_666_724)])assert.equal(parseCompanyReportLogo(value),null);
 const huge=Buffer.from(png.split(",")[1],"base64");huge.writeUInt32BE(99999,16);
 assert.equal(parseCompanyReportLogo(`data:image/png;base64,${huge.toString("base64")}`),null);
});

import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {assertAuthOrigin,AuthRequestError} from "../lib/auth-request-security.ts";
import {sessionCompany} from "../lib/permissions.ts";
import {COMPANY_REPORT_LOGO_BODY_MAX} from "../lib/company-report-logo.ts";
const route=stripTypeScriptTypes(await readFile(new URL("../app/api/company-report-logo/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
function simulate(session,readback=true){
 const writes=[];
 const handler=runInNewContext(route+"\nPUT;",{
  Buffer,NextResponse:{json:(body,init)=>({body,status:init.status})},assertAuthOrigin,AuthRequestError,
  sessionFromRequest:()=>session,sessionCompany,supabaseConfigured:()=>true,
  companyReportLogoFilter,parseCompanyReportLogo,COMPANY_REPORT_LOGO_BODY_MAX,process:{env:{}},
  supabaseRest:async(path,init)=>{const body=JSON.parse(init.body);writes.push({path,method:init.method,body});return{ok:true,json:async()=>readback?[{id:"empresa-a",logo_path:body.logo_path}]:[]};},
 });
 const call=async(company="empresa-a",origin="https://proar.test",logo=png)=>{
   const req=new Request(`https://proar.test/api/company-report-logo?company=${company}`,{method:"PUT",headers:{origin,"Content-Type":"application/json"},body:JSON.stringify({logo})});
   return handler({url:req.url,nextUrl:new URL(req.url),headers:req.headers,body:req.body});
 };
 return {writes,call};
}
test("salva ou remove só a imagem da empresa permitida e verifica a gravação",async()=>{
 const s=simulate({role:"Administrador",companyId:"empresa-a",permissions:[]});
 assert.equal((await s.call("empresa-b")).status,403);
 assert.equal((await s.call("empresa-a","https://externo.test")).status,403);
 assert.equal(s.writes.length,0);
 assert.equal((await s.call()).status,200);
 assert.equal(s.writes[0].method,"PATCH");
 assert.match(s.writes[0].path,/id=eq.empresa-a&status=eq.active/);
 assert.deepEqual(Object.keys(s.writes[0].body).sort(),["logo_path","updated_at"]);
 assert.equal((await s.call("empresa-a","https://proar.test","")).body.configured,false);
 assert.equal((await simulate({role:"Técnico",companyId:"empresa-a",permissions:[]}).call()).status,403);
 assert.equal((await simulate({role:"Administrador",companyId:"empresa-a",permissions:[]},false).call()).status,409);
});
