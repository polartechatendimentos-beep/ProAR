import {bankEvidenceMatches,bankReference} from "./automation-bank-preview.ts";
import {financeDay} from "./automation-finance-overview.ts";
type Row=Record<string,unknown>;
const idOk=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=200&&v.trim()===v;
const str=(v:unknown)=>typeof v==="string"?v.slice(0,200):"";
function unique(rows:readonly Row[]){
 const counts=new Map<string,number>();for(const r of rows)if(r&&idOk(r.id))counts.set(r.id,(counts.get(r.id)??0)+1);
 return new Map(rows.filter(r=>r&&idOk(r.id)&&counts.get(r.id)===1).map(r=>[r.id as string,r]));
}
export function reconciliationReview(accounts:readonly Row[],ledger:readonly Row[],reconciliations:readonly Row[],accountId:string,from:string,to:string,page:number){
 if(![accounts,ledger,reconciliations].every(a=>Array.isArray(a)&&a.length<=100000)||!idOk(accountId)||!financeDay(from)||!financeDay(to)||from>to||Date.parse(to)-Date.parse(from)>365*86400000||!Number.isInteger(page)||page<1||page>2000)throw Error("Filtros ou fonte inválidos.");
 if(!unique(accounts).has(accountId))throw Error("Conta financeira não confirmada.");
 const movements=unique(ledger),links=new Map<string,Row[]>(),refs=new Map<string,number>();
 let unknownLinks=0,excluded=0;
 const reconciliationIds=unique(reconciliations);
 for(const r of reconciliations){
  if(!r)continue;
  const m=idOk(r.movementId)?movements.get(r.movementId):undefined;
  if(r.accountId===accountId&&(!m||m.accountId!==accountId))unknownLinks++;
  if(r.accountId===accountId){const ref=bankReference(r.reference)?.toLowerCase();if(ref)refs.set(ref,(refs.get(ref)??0)+1);}
  if(!m||m.accountId!==accountId)continue;
  const a=links.get(m.id as string)??[];a.push(r);links.set(m.id as string,a);
 }
 type Status="verified_evidence"|"legacy"|"unreconciled"|"review";
 const rows:{id:string;date:string;kind:string;cents:number;status:Status;reference:string|null}[]=[];
 for(const m of ledger){
  if(!m||m.accountId!==accountId||!["Baixa","Estorno"].includes(String(m.kind)))continue;
  if(!idOk(m.id)||!movements.has(m.id)||typeof m.createdAt!=="string"||!financeDay(m.createdAt.slice(0,10))||typeof m.signedValue!=="number"||!Number.isFinite(m.signedValue)||Math.abs(m.signedValue)>1e9||Math.abs(m.signedValue*100-Math.round(m.signedValue*100))>0.0001||m.signedValue===0){excluded++;continue;}
  const date=m.createdAt.slice(0,10);if(date<from||date>to)continue;
  const a=links.get(m.id)??[],r=a[0],ref=r?bankReference(r.reference):null;
  let status:Status="unreconciled";
  if(a.length){status=a.length!==1||!idOk(r.id)||!reconciliationIds.has(r.id)||r.accountId!==accountId||!ref||refs.get(ref.toLowerCase())!==1?"review":r.bankEvidence===undefined?"legacy":bankEvidenceMatches(r.bankEvidence,m)&&r.date===(r.bankEvidence as Row).date?"verified_evidence":"review";}
  rows.push({id:m.id,date,kind:str(m.kind),cents:Math.round(m.signedValue*100),status,reference:status==="verified_evidence"||status==="legacy"?ref:null});
 }
 rows.sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
 const statuses=["verified_evidence","legacy","unreconciled","review"] as const;
 const summary=statuses.map(status=>{const matched=rows.filter(r=>r.status===status);return {status,count:matched.length,receiveCents:matched.reduce((s,r)=>s+Math.max(0,r.cents),0),payCents:matched.reduce((s,r)=>s+Math.max(0,-r.cents),0)};});
 if(summary.some(s=>!Number.isSafeInteger(s.receiveCents)||!Number.isSafeInteger(s.payCents)))throw Error("Totais fora do limite seguro.");
 return {accountId,from,to,page,pageSize:50,total:rows.length,summary,unknownLinks,excluded,rows:rows.slice((page-1)*50,page*50),persisted:false as const,bankBalanceConfirmed:false as const};
}
