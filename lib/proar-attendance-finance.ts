import type {ActionState,ActionRow} from "./chatdesk-actions.ts";
import {matchInboundCustomer} from "./proar-inbound-customer.ts";
import {agendaToday,validAgendaDate} from "./agenda-calendar.ts";
const norm=(v:unknown)=>typeof v==="string"?v.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().trim():"";
const id=(v:unknown):v is string=>typeof v==="string"&&/^[#a-zA-Z0-9][a-zA-Z0-9-]{0,95}$/.test(v);
const cents=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&Number.isSafeInteger(Math.round(v*100))&&Math.abs(v*100-Math.round(v*100))<1e-6?Math.round(v*100):null;
const rows=(v:unknown):ActionRow[]=>Array.isArray(v)?v.filter(x=>x&&typeof x==="object"&&!Array.isArray(x)):[];
const date=(v:unknown)=>typeof v==="string"&&validAgendaDate(v)?v:"";
const money=(v:number)=>(v/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export function financeQuestion(text:string):"invoice"|"payment"|"second-copy"|"balance"|null{
 const q=norm(text);
 if(/\b(?:nota fiscal|nfs-e|nfse|nota de servico)\b/.test(q))return "invoice";
 if(/\b(?:paguei|pagamento efetuado|ja paguei|comprovante|compensou|pagamento confirmado)\b/.test(q))return "payment";
 if(/\b(?:segunda via|2a via|2ª via|boleto|pix|copia e cola)\b/.test(q))return "second-copy";
 if(/\b(?:cobranca|financeiro|vencimento|vencido|conta a pagar|valor em aberto|saldo devedor)\b/.test(q))return "balance";
 return null;
}
type TitleState="open"|"partial"|"settled"|"reconciled"|"cancelled"|"review";
export type FinanceTitle={id:string;state:TitleState;amountCents:number|null;balanceCents:number|null;dueDate:string;overdue:boolean;orderId?:string};
export type FiscalOrder={id:string;state:"issued"|"review"};
export type AttendanceFinanceContext={status:"found"|"unresolved"|"needs_review";checkedAt:string;titles:FinanceTitle[];fiscal:FiscalOrder[];notice:string};
const unique=(list:ActionRow[],key:unknown)=>list.filter(r=>r.id===key);
function titleEvidence(title:ActionRow,ledger:ActionRow[],reconciliations:ActionRow[],now:Date):FinanceTitle{
 const key=String(title.id),amount=cents(title.value),dueDate=date(title.dueDate),orderId=id(title.serviceOrderId)?title.serviceOrderId:undefined;
 const base={id:key,amountCents:amount,balanceCents:null,dueDate,overdue:false,orderId};
 const review:FinanceTitle={...base,state:"review"};
 if(amount===null||amount<=0)return review;
 const status=norm(title.status);
 if(/^cancelad[ao]$/.test(status))return {...base,state:"cancelled"};
 const settlements=rows(title.settlementHistory),reversals=rows(title.reversalHistory);
 if(title.settlementHistory!==undefined&&(!Array.isArray(title.settlementHistory)||settlements.length!==title.settlementHistory.length)||title.reversalHistory!==undefined&&(!Array.isArray(title.reversalHistory)||reversals.length!==title.reversalHistory.length))return review;
 if(title._settlementOpening!==undefined&&cents(title._settlementOpening)!==0)return review;
 if(settlements.some(r=>!id(r.id)||unique(settlements,r.id).length!==1)||reversals.some(r=>!id(r.id)||unique(reversals,r.id).length!==1||!settlements.some(s=>s.id===r.settlementId)||reversals.filter(x=>x.settlementId===r.settlementId).length!==1))return review;
 let paid=0,proof=true,activeCount=0;
 for(const entry of settlements){
  const principal=cents(entry.principal??entry.value),value=cents(entry.value),interest=cents(entry.interest??0),discount=cents(entry.discount??0);
  if(principal===null||principal<=0||value===null||interest===null||discount===null||principal+interest-discount!==value)return review;
  const movementId="SET-"+key+"-"+entry.id,movement=unique(ledger,movementId);
  if(movement.length!==1||movement[0].titleId!==key||movement[0].settlementId!==entry.id||movement[0].accountId!==entry.accountId||movement[0].kind!=="Baixa"||cents(movement[0].signedValue)!==value)return review;
  const reverse=reversals.find(r=>r.settlementId===entry.id);
  if(reverse){
   const m=unique(ledger,"REV-"+key+"-"+reverse.id);
   if(m.length!==1||m[0].titleId!==key||m[0].reversesMovementId!==movementId||m[0].accountId!==entry.accountId||typeof m[0].signedValue!=="number"||cents(-m[0].signedValue)!==value)return review;
   continue;
  }
  activeCount++;paid+=principal;
  const reconciled=reconciliations.filter(x=>x.movementId===movementId),record=reconciled[0],evidence=record?.bankEvidence as ActionRow|undefined;
  if(reconciled.length!==1||record.accountId!==entry.accountId||!evidence||evidence.source!=="manual_statement_review"||cents(evidence.amount)!==value||!date(evidence.date)||evidence.date!==record.date||String(evidence.date)>agendaToday(now)||!String(record.reference??"").trim())proof=false;
 }
 const settled=title.settledValue===undefined&&!settlements.length&&status==="em aberto"?0:cents(title.settledValue);
 if(settled!==paid||paid>amount)return review;
 const expected=paid===0?"em aberto":paid===amount?"recebida":"recebida parcialmente";
 if(status!==expected)return review;
 const state:TitleState=paid===0?"open":paid<amount?"partial":activeCount&&proof?"reconciled":"settled";
 return {...base,state,balanceCents:amount-paid,overdue:paid<amount&&Boolean(dueDate&&dueDate<agendaToday(now))};
}
/** Employee projection only. Never associate by customer name, return payment
 * tokens, bank data, invoice keys or raw documents. */
export function attendanceFinanceContext(state:ActionState,phone:string,allowed:{finance:boolean;fiscal:boolean},now=new Date()):AttendanceFinanceContext{
 const checkedAt=now.toISOString(),empty={checkedAt,titles:[],fiscal:[]};
 const match=matchInboundCustomer(state.customers,phone);
 if(match.status!=="found"||!match.customerId)return {...empty,status:"unresolved",notice:"Confirme o cadastro e a titularidade antes de consultar."};
 const ownedOrders=state.serviceOrders.filter(o=>o.customerId===match.customerId&&id(o.id)&&unique(state.serviceOrders,o.id).length===1);
 const fiscal:FiscalOrder[]=allowed.fiscal?ownedOrders.filter(o=>Boolean(o.nfseStatus&&o.nfseStatus!=="Não emitida")).map<FiscalOrder>(o=>({id:String(o.id),state:["Autorizada","Emitida"].includes(String(o.nfseStatus))&&typeof o.nfseNumber==="string"&&o.nfseNumber.trim()&&cents(o.nfseValue)!==null&&Number(o.nfseValue)>0&&typeof o.nfseIssuedAt==="string"&&Number.isFinite(Date.parse(o.nfseIssuedAt))&&Date.parse(o.nfseIssuedAt)<=now.getTime()?"issued":"review"})): [];
 const financial=state.moduleRecords.Financeiro;
 if(allowed.finance&&!Array.isArray(financial))return {...empty,fiscal:fiscal.slice(0,12),status:"needs_review",notice:"Financeiro indisponível no escopo autorizado."};
 const all=allowed.finance?financial:[],ledger=rows(state.moduleRecords["Razão financeiro"]),reconciliations=rows(state.moduleRecords["Conciliações"]);
 const titles:FinanceTitle[]=[];let conflicts=0;
 for(const title of all){
  if(title.transactionType!=="Receber")continue;
  const link=title.serviceOrderId?unique(state.serviceOrders,title.serviceOrderId):[],linked=link.length===1&&link[0].customerId===match.customerId,direct=title.customerId===match.customerId;
  if(!direct&&!linked)continue;
  if(!id(title.id)||unique(all,title.id).length!==1||title.customerId&&title.customerId!==match.customerId||title.serviceOrderId&&!linked){conflicts++;continue;}
  titles.push(titleEvidence(title,ledger,reconciliations,now));
 }
 return {checkedAt,status:conflicts?"needs_review":"found",titles:titles.sort((a,b)=>Number(b.overdue)-Number(a.overdue)||a.dueDate.localeCompare(b.dueDate)||a.id.localeCompare(b.id)).slice(0,12),fiscal:fiscal.slice(0,12),notice:(conflicts?"Há vínculos financeiros inconsistentes; confira no ERP. ":"")+"Consulta interna, sem emissão, baixa, link de pagamento ou envio de documento. A titularidade deve ser confirmada antes de responder."};
}
export function financeResponseDraft(context:AttendanceFinanceContext,selected:string,kind:"title"|"fiscal",identityConfirmed:boolean,now=Date.now()){
 const checked=Date.parse(context.checkedAt);
 if(!identityConfirmed||context.status==="unresolved"||!id(selected)||!Number.isFinite(checked)||now<checked||now-checked>300000)return null;
 if(kind==="fiscal"){
  const matches=context.fiscal.filter(r=>r.id===selected);
  return matches.length===1&&matches[0].state==="issued"?"A NFS-e da OS "+selected+" consta emitida no ProAR. A equipe pode conferir o documento e o destinatário para disponibilizar a segunda via.":null;
 }
 const matches=context.titles.filter(r=>r.id===selected);if(matches.length!==1)return null;
 const row=matches[0];
 if(row.state==="review")return "Precisamos conferir a situação desse título com o financeiro antes de confirmar valores ou pagamentos.";
 if(row.state==="cancelled")return "Esse título consta cancelado. A equipe pode conferir o registro correto.";
 if(row.state==="reconciled")return "O título "+selected+" consta integralmente recebido, com conciliação bancária registrada.";
 if(row.state==="settled")return "O título "+selected+" consta baixado no ProAR, mas ainda precisamos conferir a conciliação bancária.";
 if(row.balanceCents===null)return null;
 return "O saldo nominal registrado do título "+selected+" é "+money(row.balanceCents)+(row.dueDate?", com vencimento em "+row.dueDate.split("-").reverse().join("/"):"")+". A equipe pode conferir a cobrança e as condições antes de enviar a segunda via.";
}
