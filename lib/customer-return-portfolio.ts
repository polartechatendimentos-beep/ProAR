import {validAgendaDate,shiftAgendaDate} from "./agenda-calendar.ts";
import {actionPhone,type ActionRow,type ActionState} from "./chatdesk-actions.ts";

/**
 * Carteira para retorno: lista toda a base de clientes (não só as conversas carregadas)
 * para a equipe decidir quem procurar. Nada aqui envia mensagem, cria tarefa ou altera dados.
 */
export const returnKinds=["orcamento","pmoc","manutencao","reativacao","primeira_compra"] as const;
export type ReturnKind=typeof returnKinds[number];
export const returnKindLabels:Record<ReturnKind,string>={
 orcamento:"Orçamento aguardando decisão",pmoc:"PMOC vencendo",manutencao:"Manutenção preventiva",reativacao:"Cliente sem serviço há muito tempo",primeira_compra:"Cadastro sem serviço",
};
export const inactiveWindows=[180,365,730] as const;
export const maintenanceWindows=[90,120,180,365] as const;
export const quoteWindows=[2,7,15,30] as const;
export type ReturnOptions={today:string;inactiveDays?:number;maintenanceDays?:number;quoteDays?:number};
export type ReturnRow={
 customerId:string;customerName:string;phone:string;kind:ReturnKind;reason:string;
 refType:"os"|"orcamento"|"cliente";refId:string;refDate:string;due:string;overdue:boolean;
 valueCents:number|null;financialAlert:boolean;
};
export type ReturnSummary={
 customers:number;rows:number;byKind:Record<ReturnKind,number>;quotedCents:number;
 skipped:{inactive:number;noPhone:number;sharedPhone:number;conflictingId:number;openOrder:number;reviewBlocked:number;upToDate:number};
};

const text=(v:unknown,max=160)=>typeof v==="string"?v.trim().slice(0,max):"";
const norm=(v:unknown)=>text(v,300).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const validId=(v:unknown):v is string=>typeof v==="string"&&/^[#a-z0-9][a-z0-9._-]{0,95}$/i.test(v);
const day=(v:unknown)=>{const raw=text(v,64);const br=raw.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:,? \d{2}:\d{2}(?::\d{2})?)?$/);const d=br?br[3]+"-"+br[2]+"-"+br[1]:/^\d{4}-\d{2}-\d{2}(?:$|T\d{2}:\d{2})/.test(raw)?raw.slice(0,10):"";return validAgendaDate(d)?d:"";};
const phonesOf=(c:ActionRow)=>[...new Set([c.whatsapp,c.phone,c.cellphone,c.mobile].flatMap(v=>{try{return typeof v==="string"&&v.trim()?[actionPhone(v)]:[];}catch{return [];}}))];
const phoneOf=(c:ActionRow)=>phonesOf(c)[0]||"";
const cents=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1e10?Math.round(v*100):null;
const daysBetween=(from:string,to:string)=>Math.round((Date.parse(to+"T12:00:00Z")-Date.parse(from+"T12:00:00Z"))/864e5);
const br=(d:string)=>d.split("-").reverse().join("/");

export const completedOrder=(o:ActionRow)=>/conclu|finaliz|encerrad|faturad|^pag/.test(norm(o.status));
export const cancelledOrder=(o:ActionRow)=>/cancel|excluid|anulad/.test(norm(o.status));
const draftOrder=(o:ActionRow)=>/^rascunho/.test(norm(o.status));
export const openOrder=(o:ActionRow)=>!completedOrder(o)&&!cancelledOrder(o)&&!draftOrder(o)&&Boolean(norm(o.status));
const waitingQuote=(q:ActionRow)=>/^(enviado|em negociacao|aguardando retorno|aguardando aprovacao do cliente)/.test(norm(q.status));
const closedQuote=(q:ActionRow)=>/^(aprovad|convertid|cancelad|recusad|rejeitad|expirad|perdid)/.test(norm(q.status));
const inactiveCustomer=(c:ActionRow)=>/inativ|excluid|arquivad|bloqueado para contato|nao contatar/.test(norm(c.status))||c.doNotContact===true||c.contactOptOut===true;
const financialAlert=(c:ActionRow)=>c.billingBlocked===true||/inadimpl|bloque|atras/.test(norm(c.financialStatus));
function pick<T extends number>(value:number|undefined,allowed:readonly T[],fallback:T):T{return allowed.includes(value as T)?value as T:fallback;}

function nextPmoc(order:ActionRow){
 const pmoc=order.pmoc&&typeof order.pmoc==="object"&&!Array.isArray(order.pmoc)?order.pmoc as ActionRow:{};
 const executions=Array.isArray(order.pmocExecutions)?order.pmocExecutions as ActionRow[]:[];
 return [day(pmoc.reviewDate),day(pmoc.nextMaintenanceDate),...executions.map(e=>day(e?.nextMaintenanceDate))].filter(Boolean).sort().reverse()[0]||"";
}

export function customerReturnPortfolio(state:ActionState,options:ReturnOptions):{rows:ReturnRow[];summary:ReturnSummary}{
 const today=options.today;
 if(!validAgendaDate(today))throw Error("Data de referência inválida.");
 if(!Array.isArray(state.customers)||!Array.isArray(state.serviceOrders))throw Error("Base de clientes indisponível.");
 const inactiveDays=pick(options.inactiveDays,inactiveWindows,365);
 const maintenanceDays=pick(options.maintenanceDays,maintenanceWindows,180);
 const quoteDays=pick(options.quoteDays,quoteWindows,7);
 const quotes=Array.isArray(state.moduleRecords?.["Orçamentos"])?state.moduleRecords["Orçamentos"]:[];
 const sales=Array.isArray(state.moduleRecords?.Vendas)?state.moduleRecords.Vendas:[];
 const salesCustomers=new Set(sales.flatMap(s=>s&&validId(s.customerId)?[s.customerId]:[]));
 const ordersBy=new Map<string,ActionRow[]>(),quotesBy=new Map<string,ActionRow[]>(),orderBudgets=new Set<string>();
 for(const o of state.serviceOrders){if(!o||typeof o!=="object")continue;if(validId(o.customerId))ordersBy.set(o.customerId,[...(ordersBy.get(o.customerId)||[]),o]);if(validId(o.sourceBudgetId))orderBudgets.add(o.sourceBudgetId);}
 for(const sale of sales){if(sale&&validId(sale.sourceBudgetId))orderBudgets.add(sale.sourceBudgetId);}
 const quoteIds=new Map<string,number>();for(const q of quotes)if(q&&validId(q.id))quoteIds.set(q.id,(quoteIds.get(q.id)||0)+1);
 for(const q of quotes){if(q&&typeof q==="object"&&validId(q.customerId))quotesBy.set(q.customerId,[...(quotesBy.get(q.customerId)||[]),q]);}
 const active=state.customers.filter(c=>c&&typeof c==="object"&&validId(c.id)&&text(c.name||c.tradeName||c.legalName));
 // Telefone repetido entre clientes: não dá para saber com quem a conversa vai cair, então fica de fora.
 const phoneCount=new Map<string,number>(),idCount=new Map<string,number>();
 // Inclui todos os números registrados, inclusive cadastro inativo ou número secundário: não adivinhar destinatário.
 for(const c of state.customers){if(!c||typeof c!=="object")continue;if(validId(c.id))idCount.set(c.id,(idCount.get(c.id)||0)+1);for(const phone of phonesOf(c))phoneCount.set(phone,(phoneCount.get(phone)||0)+1);}
 const skipped={inactive:0,noPhone:0,sharedPhone:0,conflictingId:0,openOrder:0,reviewBlocked:0,upToDate:0};
 const rows:ReturnRow[]=[];
 const seen=new Set<string>();
 for(const c of active){
  const id=c.id as string;
  if(seen.has(id))continue;seen.add(id);
  if(idCount.get(id)!==1){skipped.conflictingId++;continue;}
  if(inactiveCustomer(c)){skipped.inactive++;continue;}
  const phone=phoneOf(c);
  if(!phone){skipped.noPhone++;continue;}
  if((phoneCount.get(phone)||0)>1){skipped.sharedPhone++;continue;}
  const orders=ordersBy.get(id)||[];
  if(orders.some(openOrder)){skipped.openOrder++;continue;}
  const base={customerId:id,customerName:text(c.name||c.tradeName||c.legalName,120),phone,financialAlert:financialAlert(c)};
  const done=orders.filter(completedOrder).map(o=>({o,date:day(o.date||o.createdAt)})).filter(x=>x.date&&x.date<=today).sort((a,b)=>b.date.localeCompare(a.date));
  const customerQuotes=quotesBy.get(id)||[];
  // Não sugerir negociação de proposta duplicada, já convertida ou aguardando alçada.
  // Qualquer proposta aprovada e ainda não convertida precisa de revisão interna, não uma nova abordagem comercial.
  if(customerQuotes.some(q=>validId(q.id)&&!orderBudgets.has(q.id)&&(/^(aprovad|aceito pelo cliente)/.test(norm(q.status))||q.approvalRequired===true&&norm(q.approvalStatus)!=="aprovado"&&!closedQuote(q)))){skipped.reviewBlocked++;continue;}
  const pending=customerQuotes.filter(q=>validId(q.id)&&waitingQuote(q)&&!orderBudgets.has(q.id));
  const waiting=pending.filter(q=>validId(q.id)&&quoteIds.get(q.id)===1)
   .map(q=>({q,date:day(q.updatedAt||q.sentAt||q.date||q.createdAt),valid:day(q.endDate||q.validUntil)}))
   .sort((a,b)=>b.date.localeCompare(a.date));
  let row:ReturnRow|null=null;
  if(pending.length){
   // Se a atualização mais recente do cliente ainda não atingiu a janela, não retomar proposta anterior.
   if(waiting.length!==pending.length||waiting.some(x=>!x.date||x.date>today)){skipped.reviewBlocked++;continue;}
   if(daysBetween(waiting[0].date,today)<quoteDays){skipped.upToDate++;continue;}
   const {q,date,valid}=waiting[0],age=daysBetween(date,today);
   row={...base,kind:"orcamento",refType:"orcamento",refId:q.id as string,refDate:date,due:valid,overdue:Boolean(valid&&valid<today),valueCents:cents(q.value??q.total),
    reason:`${text(q.status,40)||"Enviado"} · registro de referência há ${age} dia(s)`+(valid?(valid<today?`, validade terminou em ${br(valid)}`:`, válido até ${br(valid)}`):", validade não informada")+"."};
  }
  if(!row){
   const horizon=shiftAgendaDate(today,30);
   const pmoc=done.map(x=>({...x,due:nextPmoc(x.o)})).find(x=>x.due);
   // Só vale se nenhum serviço foi concluído depois da data prevista (sinal de que já foi feito).
   if(pmoc&&pmoc.due<=horizon&&!done.some(x=>x.date>=shiftAgendaDate(pmoc.due,-15)&&x.o!==pmoc.o))
    row={...base,kind:"pmoc",refType:"os",refId:text(pmoc.o.id,96),refDate:pmoc.date,due:pmoc.due,overdue:pmoc.due<today,valueCents:null,
     reason:pmoc.due<today?`PMOC previsto para ${br(pmoc.due)}, data já passou.`:`PMOC previsto para ${br(pmoc.due)}.`};
  }
  if(!row&&done.length){
   const last=done[0],age=daysBetween(last.date,today),service=text(last.o.service,80)||"serviço";
   if(age>=inactiveDays)row={...base,kind:"reativacao",refType:"os",refId:text(last.o.id,96),refDate:last.date,due:"",overdue:true,valueCents:null,
    reason:`Último serviço concluído em ${br(last.date)} (${service}), há ${age} dias.`};
   else{
    const due=shiftAgendaDate(last.date,maintenanceDays);
    if(due<=shiftAgendaDate(today,15))row={...base,kind:"manutencao",refType:"os",refId:text(last.o.id,96),refDate:last.date,due,overdue:due<today,valueCents:null,
     reason:`Último serviço em ${br(last.date)} (${service}). Manutenção sugerida a cada ${maintenanceDays} dias: ${br(due)}.`};
   }
  }
  if(!row&&!salesCustomers.has(id)&&!customerQuotes.some(q=>validId(q.id)&&orderBudgets.has(q.id))&&!orders.some(o=>!cancelledOrder(o))&&!(quotesBy.get(id)||[]).some(q=>!closedQuote(q))){
   const since=day(c.createdAt||c.registeredAt||c.date);
   if(since&&daysBetween(since,today)>=30)row={...base,kind:"primeira_compra",refType:"cliente",refId:id,refDate:since,due:"",overdue:false,valueCents:null,
    reason:`Cadastrado em ${br(since)} e ainda sem OS nem orçamento em aberto.`};
  }
  if(row)rows.push(row);else skipped.upToDate++;
 }
 const order:Record<ReturnKind,number>={orcamento:0,pmoc:1,manutencao:2,reativacao:3,primeira_compra:4};
 rows.sort((a,b)=>order[a.kind]-order[b.kind]||Number(b.overdue)-Number(a.overdue)||(a.due||a.refDate).localeCompare(b.due||b.refDate)||a.customerName.localeCompare(b.customerName,"pt-BR")||a.customerId.localeCompare(b.customerId));
 const byKind=Object.fromEntries(returnKinds.map(k=>[k,rows.filter(r=>r.kind===k).length])) as Record<ReturnKind,number>;
 return {rows,summary:{customers:active.length,rows:rows.length,byKind,quotedCents:rows.reduce((n,r)=>n+(r.kind==="orcamento"&&r.valueCents?r.valueCents:0),0),skipped}};
}

/** Texto inicial para a equipe revisar e editar; nunca é enviado sem alguém apertar Enviar. */
export function returnMessageSuggestion(row:Pick<ReturnRow,"kind"|"customerName"|"due"|"refId">,companyName:string){
 const first=row.customerName.trim().split(/\s+/)[0]||"";
 const hello=`Olá${first?", "+first:""}! Aqui é da ${companyName.trim()||"nossa equipe"}.`;
 switch(row.kind){
  case "orcamento":return `${hello} Gostaria de saber se ainda precisa do serviço referente ao seu orçamento. Se tiver interesse, podemos conferir as condições e atualizar a proposta.`;
  case "pmoc":return `${hello} A próxima manutenção do PMOC está prevista para ${row.due?br(row.due):"os próximos dias"}. Quer que a gente já reserve um horário?`;
  case "manutencao":return `${hello} Já está chegando a hora da manutenção preventiva do seu ar-condicionado. Quer que a gente agende uma visita?`;
  case "reativacao":return `${hello} Faz um tempo que não cuidamos do seu ar-condicionado. Quer agendar uma limpeza ou revisão?`;
  case "primeira_compra":return `${hello} Você tem cadastro com a gente e queria saber se podemos ajudar com instalação, limpeza ou manutenção do seu ar-condicionado.`;
 }
}

export const returnPriorities=["all","overdue","upcoming"] as const;
export type ReturnPriority=typeof returnPriorities[number];
/** Search and priority apply to the entire calculated portfolio, not just a page. */
export function filterReturnPortfolio(rows:ReturnRow[],kind:ReturnKind|"",query:string,priority:ReturnPriority){
 const q=norm(query);
 return rows.filter(row=>(!kind||row.kind===kind)&&(!q||[row.customerName,row.refId,row.customerId].some(value=>norm(value).includes(q)))&&(priority==="all"||priority==="overdue"&&row.overdue||priority==="upcoming"&&!row.overdue&&Boolean(row.due)));
}
/** A fresh row must match the displayed evidence before a conversation is prepared. */
export function sameReturnRow(a:ReturnRow,b:ReturnRow){
 return (["customerId","customerName","phone","kind","refType","refId","refDate","due","overdue","valueCents","financialAlert","reason"] as const).every(k=>a[k]===b[k]);
}
