import test from "node:test";
import assert from "node:assert/strict";
import { npsCategory, npsCompanyPrefix, npsRecordId, npsRequestMessage, npsSurveyOpen, safeGoogleReviewUrl, summarizeNps, validateNpsAnswer } from "../lib/service-order-nps.ts";
import { validateChatCompanyProfile } from "../lib/chatdesk-company-profile.ts";

test("NPS separa promotores, neutros e detratores", () => {
  assert.equal(npsCategory(10), "promotor");
  assert.equal(npsCategory(9), "promotor");
  assert.equal(npsCategory(8), "neutro");
  assert.equal(npsCategory(7), "neutro");
  assert.equal(npsCategory(6), "detrator");
  assert.equal(npsCategory(0), "detrator");
});

test("pesquisa abre só com OS concluída e pesquisa ativa", () => {
  assert.equal(npsSurveyOpen({ status: "Concluída", npsEnabled: true }), true);
  assert.equal(npsSurveyOpen({ status: "Concluída", npsEnabled: false }), false);
  assert.equal(npsSurveyOpen({ status: "Concluída" }), false);
  assert.equal(npsSurveyOpen({ status: "Aguardando assinatura", npsEnabled: true }), false);
  assert.equal(npsSurveyOpen({ status: "Em atendimento", npsEnabled: true }), false);
  assert.equal(npsSurveyOpen(null), false);
});

test("resposta aceita nota inteira de 0 a 10 e comentário curto", () => {
  assert.deepEqual(validateNpsAnswer({ score: 9, comment: "  Ótimo técnico\u0007 " }), { score: 9, comment: "Ótimo técnico" });
  assert.deepEqual(validateNpsAnswer({ score: 0 }), { score: 0, comment: "" });
  assert.throws(() => validateNpsAnswer({ score: 11 }), /0 a 10/);
  assert.throws(() => validateNpsAnswer({ score: 7.5 }), /0 a 10/);
  assert.throws(() => validateNpsAnswer({ score: "9" }), /0 a 10/);
  assert.throws(() => validateNpsAnswer({ score: 8, comment: "x".repeat(501) }), /500/);
  assert.throws(() => validateNpsAnswer({ score: 8, comment: 5 }), /Comentário/);
  assert.throws(() => validateNpsAnswer(null), /inválida/);
});

test("resumo calcula NPS como % promotores menos % detratores", () => {
  assert.deepEqual(summarizeNps([]), { count: 0, promoters: 0, passives: 0, detractors: 0, score: null, average: null });
  const summary = summarizeNps([{ score: 10 }, { score: 9 }, { score: 8 }, { score: 3 }]);
  assert.equal(summary.count, 4);
  assert.equal(summary.promoters, 2);
  assert.equal(summary.passives, 1);
  assert.equal(summary.detractors, 1);
  assert.equal(summary.score, 25);
  assert.equal(summary.average, 7.5);
  assert.equal(summarizeNps([{ score: 42 }]).count, 0);
});

test("registro da resposta fica separado por empresa e OS", () => {
  assert.equal(npsRecordId("polartech-principal", "OS-10"), "osnps-polartech-principal-OS-10");
  assert.equal(npsRecordId("a/b", "x?y"), "osnps-ab-xy");
  assert.ok(npsRecordId("polartech-principal", "OS-10").startsWith(npsCompanyPrefix("polartech-principal")));
});

test("link do Google aceita só https em domínios do Google", () => {
  assert.equal(safeGoogleReviewUrl("https://g.page/r/abc123/review"), "https://g.page/r/abc123/review");
  assert.equal(safeGoogleReviewUrl("https://search.google.com/local/writereview?placeid=X"), "https://search.google.com/local/writereview?placeid=X");
  assert.equal(safeGoogleReviewUrl("http://g.page/r/abc"), "");
  assert.equal(safeGoogleReviewUrl("https://g.page.evil.com/r/abc"), "");
  assert.equal(safeGoogleReviewUrl("https://user:pw@g.page/r/abc"), "");
  assert.equal(safeGoogleReviewUrl("javascript:alert(1)"), "");
  assert.equal(safeGoogleReviewUrl(""), "");
});

test("perfil da empresa guarda o link de avaliação válido e recusa outro site", () => {
  const base = { tone: "direto", serviceArea: "Mirassol", catalog: [], departments: ["Geral"] };
  assert.equal(validateChatCompanyProfile({ ...base, googleReviewUrl: "https://g.page/r/abc" }).googleReviewUrl, "https://g.page/r/abc");
  assert.equal("googleReviewUrl" in validateChatCompanyProfile({ ...base, googleReviewUrl: "  " }), false);
  assert.throws(() => validateChatCompanyProfile({ ...base, googleReviewUrl: "https://exemplo.com/avaliar" }), /Google/);
});

test("mensagem de pedido de avaliação leva o link da OS", () => {
  const text = npsRequestMessage("OS-77", "https://polartech.proar.online/os/abc", "PolarTech");
  assert.match(text, /OS-77/);
  assert.match(text, /https:\/\/polartech\.proar\.online\/os\/abc$/);
  assert.match(text, /com a PolarTech/);
});

test("relatório rejeita nota ausente, responde pelo escopo exato e declara amostra truncada",async()=>{
 const {npsReportSample}=await import("../lib/service-order-nps.ts");
 const base={companyId:"empresa.a",orderId:"OS1",score:0,answeredAt:"2026-12-18T12:00:00Z"};
 const data=npsReportSample([{payload:base},{payload:{...base,score:10}},
  {payload:{...base,orderId:"OS2",score:null}},{payload:{...base,orderId:"OS3",score:"0"}},
  {payload:{...base,orderId:"OS4",companyId:"empresaa",score:10}},
  {payload:{...base,orderId:"OS5",score:10}}],"empresa.a",5);
 assert.equal(data.summary.count,1);
 assert.equal(data.summary.score,-100);
 assert.deepEqual(data.sample,{limit:5,partial:true});
 assert.equal(npsReportSample([{payload:{...base,score:null}}],"empresa.a").summary.score,null);
});
