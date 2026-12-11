import test from "node:test";
import assert from "node:assert/strict";
import {parseBankOfx} from "../lib/automation-bank-preview.ts";
import {normalizeStatement,statementPeriod} from "../lib/automation-bank-adapter.ts";
const ofx=(transactions,currency="BRL")=>`OFXHEADER:100
<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>${currency}
<BANKACCTFROM><BANKID>000</BANKID><ACCTID>QA</ACCTID></BANKACCTFROM>
<BANKTRANLIST>${transactions}</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
const tr=(reference,date="20261209120000.000[-3:BRT]",amount="-12.34")=>`<STMTTRN><TRNTYPE>DEBIT
<DTPOSTED>${date}
<TRNAMT>${amount}
<FITID>${reference}
<MEMO>Não exportar descrição</STMTTRN>`;
test("OFX: sinais, datas, FITID e minimização",()=>assert.deepEqual(parseBankOfx(ofx(tr("QA-1")+tr("QA-2","20261210","30.00"))),[{date:"2026-12-09",amount:-12.34,reference:"QA-1"},{date:"2026-12-10",amount:30,reference:"QA-2"}]));
test("OFX: rejeita moeda, referência repetida, data impossível, múltiplas contas e DTD",()=>{
 assert.throws(()=>parseBankOfx(ofx(tr("QA-1"),"USD")));
 assert.throws(()=>parseBankOfx(ofx(tr("QA-1")+tr("qa-1"))));
 assert.throws(()=>parseBankOfx(ofx(tr("QA-1","20260231"))));
 assert.throws(()=>parseBankOfx(ofx(tr("QA-1"))+ofx(tr("QA-2"))));
 assert.throws(()=>parseBankOfx("<!DOCTYPE OFX>"+ofx(tr("QA-1"))));
});
const req={companyId:"qa",accountId:"bank",providerAccountId:"provider-qa",from:"2026-01-01",to:"2026-01-07"};
const response={...req,currency:"BRL",partial:false,rows:[{date:"2026-01-03",amount:-10,reference:"QA-1",description:"não retornar"}]};
test("Adaptador: vinculação, minimização, período e duplicidade",()=>{
 assert.deepEqual(normalizeStatement(response,req),{rows:[{date:"2026-01-03",amount:-10,reference:"QA-1"}],partial:false});
 assert.throws(()=>normalizeStatement({...response,providerAccountId:"other"},req));
 assert.throws(()=>normalizeStatement({...response,companyId:"other"},req));
 assert.throws(()=>normalizeStatement({...response,rows:[{...response.rows[0],date:"2026-01-08"}]},req));
 assert.throws(()=>normalizeStatement({...response,rows:[response.rows[0],response.rows[0]]},req));
 assert.equal(normalizeStatement({...response,partial:true},req).partial,true);
 assert.ok(statementPeriod("2020-01-01","2020-01-07"));
 assert.equal(statementPeriod("2020-01-01","2020-01-08"),null);
 assert.equal(statementPeriod("2099-01-01","2099-01-01"),null);
});
