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
