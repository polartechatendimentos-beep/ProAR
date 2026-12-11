import {validBankRow,bankReference,type StatementRow} from "./automation-bank-preview.ts";
// ProAR contract for a separately authorized, read-only banking adapter.
// Not a direct implementation of any bank or Open Finance protocol.
export type StatementRequest={companyId:string;accountId:string;providerAccountId:string;from:string;to:string};
export function bankAdapterConfig(){
 try{
 const u=new URL(process.env.PROAR_BANK_STATEMENT_URL||""),token=process.env.PROAR_BANK_STATEMENT_TOKEN||"",accountId=process.env.PROAR_BANK_STATEMENT_ACCOUNT_ID||"",providerAccountId=process.env.PROAR_BANK_STATEMENT_PROVIDER_ACCOUNT_ID||"";
 if(process.env.PROAR_BANK_STATEMENT_ENABLED!=="true"||u.protocol!=="https:"||u.username||u.password||u.hash||u.port||token.length<32||accountId.length<1||accountId.length>200||! /^[A-Za-z0-9_.:/-]{3,200}$/.test(providerAccountId))return null;
 return {url:u.href,token,accountId,providerAccountId};
 }catch{return null;}
}
export function statementPeriod(from:unknown,to:unknown){
 if(!validBankRow({date:from,amount:1})||!validBankRow({date:to,amount:1})||typeof from!=="string"||typeof to!=="string")return null;
 const diff=(Date.parse(to)-Date.parse(from))/86400000;
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
 const today=["year","month","day"].map(k=>parts.find(p=>p.type===k)?.value??"").join("-");
 return diff>=0&&diff<=6&&to<=today?{from,to}:null;
}
export function normalizeStatement(raw:unknown,req:StatementRequest){
 if(!raw||typeof raw!=="object")throw Error("Resposta inválida.");
 const x=raw as Record<string,unknown>;
 if(x.companyId!==req.companyId||x.accountId!==req.accountId||x.providerAccountId!==req.providerAccountId||x.currency!=="BRL"||x.from!==req.from||x.to!==req.to||typeof x.partial!=="boolean"||!Array.isArray(x.rows)||x.rows.length>100)throw Error("Conta, período ou resultado divergente.");
 const seen=new Set<string>();
 const rows:StatementRow[]=x.rows.map((r:unknown)=>{
  if(!r||typeof r!=="object"||!validBankRow(r))throw Error("Lançamento inválido.");
  const reference=bankReference((r as Record<string,unknown>).reference);
  if(!reference||! /^[A-Za-z0-9_.:/-]{3,200}$/.test(reference)||seen.has(reference.toLowerCase())||r.date<req.from||r.date>req.to)throw Error("Referência ou período divergente.");
  seen.add(reference.toLowerCase());return {date:r.date,amount:r.amount,reference};
 });
 return {rows,partial:x.partial};
}
export async function fetchBankStatement(companyId:string,accountId:string,period:{from:string;to:string}){
 const cfg=bankAdapterConfig();
 if(!cfg||accountId!==cfg.accountId)throw Error("Conta não configurada.");
 const req:StatementRequest={companyId,accountId,providerAccountId:cfg.providerAccountId,...period};
 const r=await fetch(cfg.url,{method:"POST",headers:{Authorization:"Bearer "+cfg.token,"Content-Type":"application/json"},body:JSON.stringify(req),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)});
 if(!r.ok||!r.body)throw Error("Consulta não confirmada.");
 const reader=r.body.getReader(),chunks:Uint8Array[]=[];let length=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>262144)throw Error("Resposta acima do limite.");chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 return normalizeStatement(JSON.parse(Buffer.concat(chunks).toString("utf8")),req);
}
