import {validAgendaDate,shiftAgendaDate} from "./agenda-calendar.ts";
export type CommercialRow={id:string;customerId?:string;sourceBudgetId?:string;status?:string;value?:number;endDate?:string;date?:string;seller?:string;approvalRequired?:boolean;approvalStatus?:string};
const norm=(s:unknown)=>typeof s==="string"?s.trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase():"";
const id=(v:unknown)=>typeof v==="string"&&v.trim()?v.trim():"";
const cents=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1e12?Math.round(v*100):null;
const open=new Set(["enviado","aguardando retorno","em negociacao","aprovado"]);
const closed=new Set(["perdido","cancelado","recusado","rejeitado","expirado"]);
const confirmedSales=new Set(["pedido confirmado","venda confirmada","faturado","concluido"]);
const validOrders=new Set(["aberta","agendada","em deslocamento","em andamento","em execucao","aguardando peca","aguardando aprovacao","concluida","finalizada","faturada"]);
const terminal=new Set(["cancelado","cancelada","estornado","estornada","anulado","anulada","excluido","excluida","rascunho","em elaboracao"]);
function index(rows:CommercialRow[],key:"id"|"sourceBudgetId"){
 const out=new Map<string,CommercialRow[]>();for(const r of rows){const k=id(r[key]);if(k)out.set(k,[...(out.get(k)??[]),r]);}return out;
}
export function commercialInsights(quotes:CommercialRow[],sales:CommercialRow[],orders:CommercialRow[],today:string){
 if(!validAgendaDate(today))throw Error("Data inválida.");
 const qi=index(quotes,"id"),si=index(sales,"id"),oi=index(orders,"id"),sb=index(sales,"sourceBudgetId"),ob=index(orders,"sourceBudgetId");
 const end=shiftAgendaDate(today,3);
 const result={outcomes:[] as {id:string;state:"converted"|"closed"|"open"|"review"|"draft"}[],total:0,excluded:0,drafts:0,closed:0,converted:0,open:0,review:0,openCents:0,unpriced:0,expired:0,dueSoon:0,approvedPending:0,missingDate:0,priorities:[] as {id:string;status:string;due:string;reason:string;rank:number;value:number|null}[],sellers:[] as {seller:string;open:number;converted:number;openCents:number;unpriced:number}[]};
 const groups=new Map<string,typeof result.sellers[number]>();
 for(const q of quotes){
  if(!id(q.id)||qi.get(id(q.id))?.length!==1){result.excluded++;continue;}result.total++;
  const status=norm(q.status),amount=cents(q.value);
  const ss=sb.get(q.id)??[],os=ob.get(q.id)??[];
  const valid=(r:CommercialRow,ids:Map<string,CommercialRow[]>)=>Boolean(id(q.customerId)&&r.customerId===q.customerId&&ids.get(id(r.id))?.length===1&&(ids===si?confirmedSales:validOrders).has(norm(r.status)));
  const ambiguity=(rows:CommercialRow[],ids:Map<string,CommercialRow[]>)=>rows.some(r=>r.customerId!==q.customerId||!id(r.id)||ids.get(id(r.id))?.length!==1||(!valid(r,ids)&&!terminal.has(norm(r.status))))||rows.filter(r=>valid(r,ids)).length>1;
  const conflict=ambiguity(ss,si)||ambiguity(os,oi);
  const linked=!conflict&&(ss.some(r=>valid(r,si))||os.some(r=>valid(r,oi)));
  const seller=id(q.seller)||"Não informado",g=groups.get(seller)??{seller,open:0,converted:0,openCents:0,unpriced:0};groups.set(seller,g);
  if(conflict||(!linked&&status.startsWith("convertid"))||(linked&&closed.has(status))){result.outcomes.push({id:q.id,state:"review"});result.review++;result.priorities.push({id:q.id,status:q.status??"",due:q.endDate??"",reason:"Conferir vínculo de conversão e situação",rank:0,value:amount});continue;}
  if(linked){result.outcomes.push({id:q.id,state:"converted"});result.converted++;g.converted++;continue;}
  if(status==="em elaboracao"){result.outcomes.push({id:q.id,state:"draft"});result.drafts++;continue;}
  if(closed.has(status)){result.outcomes.push({id:q.id,state:"closed"});result.closed++;continue;}
  if(!open.has(status)){result.outcomes.push({id:q.id,state:"review"});result.review++;result.priorities.push({id:q.id,status:q.status??"",due:q.endDate??"",reason:"Conferir situação cadastrada",rank:0,value:amount});continue;}
  result.outcomes.push({id:q.id,state:"open"});result.open++;g.open++;if(amount===null){result.unpriced++;g.unpriced++;}else{result.openCents+=amount;g.openCents+=amount;}
  const due=q.endDate??"",validDue=validAgendaDate(due);let reason="Acompanhar retorno",rank=5;
  if(!validDue){result.missingDate++;reason="Conferir validade";rank=1;}
  else if(due<today){result.expired++;reason="Validade vencida — revisar antes de negociar";rank=1;}
  else if(due<=end){result.dueSoon++;reason="Validade vence em até 3 dias";rank=3;}
  if(q.approvalRequired&&q.approvalStatus!=="Aprovado"){reason="Conferir aprovação interna"+(rank===1?" e validade":"");rank=1;}
  else if(status==="aprovado"){result.approvedPending++;if(rank>2){reason="Aceite registrado — conferir conversão";rank=2;}}
  result.priorities.push({id:q.id,status:q.status??"",due,reason,rank,value:amount});
 }
 result.sellers=[...groups.values()].filter(g=>g.open||g.converted).sort((a,b)=>b.open-a.open||a.seller.localeCompare(b.seller,"pt-BR"));
 result.priorities.sort((a,b)=>a.rank-b.rank||(validAgendaDate(a.due)?a.due:"9999-12-31").localeCompare(validAgendaDate(b.due)?b.due:"9999-12-31")||a.id.localeCompare(b.id));
 return result;
}
