import assert from "node:assert/strict";
import {parseBankOfx} from "../lib/automation-bank-ofx.ts";
const sgml=(rows,account="123456",currency="BRL")=>`OFXHEADER:100
DATA:OFXSGML
VERSION:102
<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>${currency}
<BANKACCTFROM><BANKID>748<ACCTID>${account}<ACCTTYPE>CHECKING</BANKACCTFROM><BANKTRANLIST><DTSTART>20261201<DTEND>20261210${rows}</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
const row=(id="TX-001",date="20261209120000.000[-3:BRT]",amount="-42.18")=>`<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>${date}<TRNAMT>${amount}<FITID>${id}<MEMO>private description</STMTTRN>`;
const parsed=parseBankOfx(sgml(row()+row("TX-002","20261210","1250.00")));
assert.deepEqual(parsed,{accountSuffix:"3456",rows:[{date:"2026-12-09",amount:-42.18,reference:"TX-001"},{date:"2026-12-10",amount:1250,reference:"TX-002"}]});
assert.ok(!JSON.stringify(parsed).includes("private description"));
assert.throws(()=>parseBankOfx(sgml(row()+row("tx-001"))),/FITID repetido/);
assert.throws(()=>parseBankOfx(sgml(row(),"123456","USD")),/BRL/);
assert.throws(()=>parseBankOfx(sgml(row("TX-003","20260230"))),/inválido/);
assert.throws(()=>parseBankOfx(sgml(row("TX-003","20261210","1.001"))),/inválido/);
assert.throws(()=>parseBankOfx(sgml(row().replace("<MEMO>","<CORRECTFITID>OTHER<MEMO>"))),/não suportada/);
assert.throws(()=>parseBankOfx(sgml(row()).replace("</STMTRS>","</STMTRS><STMTRS></STMTRS>")),/múltiplas contas/);
assert.throws(()=>parseBankOfx(sgml(Array.from({length:101},(_,i)=>row("TX-"+i)).join(""))),/100 lançamentos/);
assert.throws(()=>parseBankOfx(sgml(row()).replace("</STMTTRN>","")),/completos/);
const xml='<?xml version="1.0" encoding="UTF-8"?><OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>BRL</CURDEF><BANKACCTFROM><BANKID>748</BANKID><ACCTID>9876</ACCTID></BANKACCTFROM><BANKTRANLIST><STMTTRN><DTPOSTED>20261210120000</DTPOSTED><TRNAMT>100.00</TRNAMT><FITID>REF-123</FITID></STMTTRN></BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>';
assert.deepEqual(parseBankOfx(xml),{accountSuffix:"9876",rows:[{date:"2026-12-10",amount:100,reference:"REF-123"}]});
console.log("OFX: SGML/XML, moeda, conta, FITID, limites e dados mínimos OK");
