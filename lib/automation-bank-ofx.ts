import {validBankRow,bankReference,type BankRow} from "./automation-bank-preview.ts";
export type OfxBankRow=BankRow&{reference:string};
export type OfxStatement={accountSuffix:string;rows:OfxBankRow[]};
// Supported subset: one BRL bank statement, OFX 1.x SGML or 2.x XML.
function aggregate(text:string,tag:string){
 const starts=[...text.matchAll(new RegExp("<"+tag+">","gi"))],ends=[...text.matchAll(new RegExp("</"+tag+">","gi"))];
 if(starts.length!==1||ends.length!==1||starts[0].index!>=ends[0].index!)throw Error("Estrutura OFX inválida ou múltiplas contas.");
 return text.slice(starts[0].index!+starts[0][0].length,ends[0].index);
}
function field(text:string,tag:string){
 const matches=[...text.matchAll(new RegExp("<"+tag+">([^<\\r\\n]*)","gi"))];
 if(matches.length!==1)throw Error("Campo OFX ausente ou duplicado: "+tag+".");
 const value=matches[0][1].trim();
 if(!value||/[&<>\x00-\x1f\x7f]/.test(value))throw Error("Campo OFX não suportado: "+tag+".");
 return value;
}
export function parseBankOfx(input:string):OfxStatement{
 if(input.length>262144)throw Error("OFX acima de 256 KB.");
 if(/<!|<\s*(?:CORRECTFITID|CORRECTACTION|CURRENCY|ORIGCURRENCY)\b/i.test(input))throw Error("OFX com estrutura, correção ou moeda alternativa não suportada.");
 const ofx=aggregate(input,"OFX");
 if(/<\/?(?:CCSTMTRS|INVSTMTRS|LOANSTMTRS)\b/i.test(ofx))throw Error("Use extrato de conta bancária, não cartão, investimento ou empréstimo.");
 const statement=aggregate(ofx,"STMTRS"),account=aggregate(statement,"BANKACCTFROM"),list=aggregate(statement,"BANKTRANLIST");
 if(field(statement,"CURDEF").toUpperCase()!=="BRL")throw Error("Apenas extratos em reais (BRL).");
 const accountId=field(account,"ACCTID");
 if(accountId.length>100||!/^[-a-zA-Z0-9.]+$/.test(accountId))throw Error("Identificador de conta OFX não suportado.");
 const blocks=[...list.matchAll(/<STMTTRN>([\s\S]*?)<\/STMTTRN>/gi)];
 const starts=[...ofx.matchAll(/<STMTTRN>/gi)].length,ends=[...ofx.matchAll(/<\/STMTTRN>/gi)].length;
 if(!blocks.length||blocks.length>100||blocks.length!==starts||blocks.length!==ends)throw Error("OFX deve conter de 1 a 100 lançamentos completos em uma única conta.");
 const seen=new Set<string>();
 const rows=blocks.map((block,i)=>{
  const d=field(block[1],"DTPOSTED"),value=field(block[1],"TRNAMT"),reference=bankReference(field(block[1],"FITID"));
  if(!/^\d{8}(?:\d{6}(?:\.\d{1,3})?(?:\[[+-]?\d{1,2}(?:\.\d+)?:[A-Za-z0-9_+-]+\])?)?$/.test(d)||!/^[-+]?\d{1,10}(?:\.\d{1,2})?$/.test(value)||!reference)throw Error("Lançamento OFX inválido: "+(i+1)+".");
  const row={date:d.slice(0,4)+"-"+d.slice(4,6)+"-"+d.slice(6,8),amount:Number(value),reference};
  if(!validBankRow(row)||seen.has(reference.toLowerCase()))throw Error("Lançamento inválido ou FITID repetido: "+(i+1)+".");
  seen.add(reference.toLowerCase());return row;
 });
 return {accountSuffix:accountId.slice(-4),rows};
}
