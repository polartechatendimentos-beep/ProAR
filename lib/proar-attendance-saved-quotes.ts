import type {ActionState} from "./chatdesk-actions.ts";
import {matchInboundCustomer} from "./proar-inbound-customer.ts";
import {agendaToday} from "./agenda-calendar.ts";
const statuses=["Em elaboração","Enviado","Aguardando retorno","Em negociação","Aprovado","Perdido","Cancelado","Convertido em OS","Convertido em pedido"] as const;
type SavedQuoteStatus=typeof statuses[number];
export type SavedQuoteRow={id:string;status:SavedQuoteStatus;validUntil:string;unit:string;totalCents:number|null;expired:boolean};
export type SavedQuoteContext={status:"found"|"unresolved"|"needs_review";customerId?:string;rows:SavedQuoteRow[];count?:number;checkedAt:string;notice:string};
const clean=(v:unknown,max=120)=>typeof v==="string"&&v.trim().length<=max&&!/[\u0000-\u001f\u007f]/.test(v)?v.trim():"";
const idValid=(v:unknown):v is string=>typeof v==="string"&&/^[#a-zA-Z0-9][a-zA-Z0-9-]{0,95}$/.test(v);
const date=(v:unknown)=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v?v:"";
/** Staff-only projection of saved quotes. Never infer historical ownership
 * from customer name, or expose link tokens, item details, margins or notes. */
export function savedQuoteContext(state:ActionState,phone:string,now=new Date()):SavedQuoteContext{
 const checkedAt=now.toISOString(),match=matchInboundCustomer(state.customers,phone);
 const noMatch={status:"unresolved" as const,rows:[],checkedAt,notice:"Não foi possível confirmar um cadastro ativo e único pelo telefone. Confira o cliente antes de consultar orçamentos."};
 if(match.status!=="found"||!match.customerId)return noMatch;
 const rows=state.moduleRecords["Orçamentos"];
 if(!Array.isArray(rows))return {status:"needs_review",rows:[],checkedAt,notice:"Cadastro de orçamentos indisponível. Não foi possível confirmar a existência de propostas."};
 const owned=rows.filter(r=>r.customerId===match.customerId),counts=new Map<unknown,number>();
 for(const row of rows)counts.set(row.id,(counts.get(row.id)??0)+1);
 if(owned.some(r=>!idValid(r.id)||counts.get(r.id)!==1||!statuses.includes(r.status as SavedQuoteStatus)))return {status:"needs_review",rows:[],checkedAt,notice:"Há orçamentos com identificador duplicado ou situação não reconhecida. Confira o ERP."};
 const today=agendaToday(now);
 const result=owned.map(r=>{
  const validUntil=date(r.endDate),totalCents=typeof r.value==="number"&&Number.isFinite(r.value)&&r.value>=0&&Number.isSafeInteger(Math.round(r.value*100))?Math.round(r.value*100):null;
  return {id:String(r.id),status:r.status as SavedQuoteStatus,validUntil,unit:clean(r.unit),totalCents,expired:Boolean(validUntil&&validUntil<today)};
 }).sort((a,b)=>Number(["Em elaboração","Enviado","Aguardando retorno","Em negociação"].includes(b.status))-Number(["Em elaboração","Enviado","Aguardando retorno","Em negociação"].includes(a.status))||b.validUntil.localeCompare(a.validUntil)||a.id.localeCompare(b.id));
 const customer=state.customers.find(r=>r.id===match.customerId);
 const name=clean(customer?.name).toLocaleLowerCase("pt-BR");
 const legacy=Boolean(name&&rows.some(r=>!r.customerId&&clean(r.client).toLocaleLowerCase("pt-BR")===name));
 return {status:"found",customerId:match.customerId,count:result.length,rows:result.slice(0,12),checkedAt,notice:"Consulta interna de propostas com vínculo explícito ao cliente. Nenhum envio, aceite ou agendamento realizado."+(legacy?" Há registros antigos sem vínculo; confira separadamente no ERP.":"")};
}
export function quoteContextDraft(context:SavedQuoteContext,id:string,identityConfirmed:boolean,now=Date.now()){
 const checked=Date.parse(context.checkedAt);
 if(context.status!=="found"||!identityConfirmed||!Number.isFinite(checked)||now<checked||now-checked>300_000)return null;
 const matches=context.rows.filter(r=>r.id===id);
 if(matches.length!==1||matches[0].status==="Em elaboração")return null;
 const row=matches[0];
 return "O orçamento "+row.id+" está registrado como "+row.status+"."+(row.expired?" A validade registrada terminou; podemos conferir uma versão atualizada.":" Podemos conferir as condições vigentes com a equipe.");
}
