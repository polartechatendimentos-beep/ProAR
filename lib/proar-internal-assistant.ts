import {agendaToday,validAgendaDate} from "./agenda-calendar.ts";
import {matchesServiceOrderFilter} from "./dashboard-order-filters.ts";
type Row=Record<string,unknown>;
export type InternalQuery={kind:"agenda"|"orders"|"order"|"customer"|"budget"|"stock"|"finance";module:string;permission:string;term?:string;filter?:string;offset?:number};
export type InternalAnswer={answer:string;module?:string;recordId?:string;count?:number};
const norm=(v:unknown)=>String(v??"").normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().trim().replace(/\s+/g," ");
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
const rows=(v:unknown):Row[]=>Array.isArray(v)?v.filter((x):x is Row=>Boolean(x&&typeof x==="object"&&!Array.isArray(x))):[];
const safe=(v:unknown,fallback="Não informado")=>str(v).slice(0,160)||fallback;
const money=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)?v.toLocaleString("pt-BR",{style:"currency",currency:"BRL"}):"Não informado";
const dateText=(v:unknown)=>validAgendaDate(str(v))?str(v).split("-").reverse().join("/"):"Data não informada";
export const internalPrompts=["Agenda de hoje","Agenda de amanhã","OS atrasadas","OS em aberto","Consultar OS #15561","Buscar cliente:","Orçamentos pendentes","Estoque de cobre","Contas vencidas"];
export function parseInternalQuery(message:string):InternalQuery|null{
 const q=norm(message).replace(/[?!.]+$/,"").trim();
 // Consulta estritamente delimitada. Nenhuma ação de escrita é interpretada.
 if(!q||q.length>300||/\b(apag[ae]|exclu[ai]|cancel[ae]|cri[ae]|cadastr[ae]|alter[ae]|edit[ae]|salv[ae]|envi[ae]|baix[ae]|pag[ae]|agende|agendar|remarqu[ei]|emita|ignore|execute|transfira)\b/.test(q))return null;
 const prefix="(?:(?:qual(?: e)?|quais(?: sao)?|quantas|quantos|mostrar|mostre|listar|liste|consultar|consulte|ver|busque|buscar)\\s+)?";
 let m=q.match(new RegExp("^"+prefix+"(?:a )?agenda(?: (?:de|para))? (hoje|amanha)$"));
 if(m)return {kind:"agenda",module:"Agenda",permission:"os.visualizar",offset:m[1]==="amanha"?1:0};
 m=q.match(new RegExp("^"+prefix+"(?:as )?(?:o\\.?s\\.?|ordens de servico)(?: estao)? (atrasadas?|em aberto|abertas?)$"));
 if(m)return {kind:"orders",module:"Ordens de serviço",permission:"os.visualizar",filter:m[1].startsWith("atrasad")?"Atrasadas":"Em aberto"};
 m=q.match(new RegExp("^"+prefix+"(?:a )?(?:o\\.?s\\.?|ordem de servico)\\s*#?\\s*([a-z0-9_-]{1,50})$"));
 if(m)return {kind:"order",module:"Ordens de serviço",permission:"os.visualizar",term:m[1]};
 m=q.match(new RegExp("^"+prefix+"(?:o )?cliente(?:\\s*:\\s*|\\s+)(.{2,100})$"));
 if(m)return {kind:"customer",module:"Clientes",permission:"clientes.visualizar",term:m[1]};
 m=q.match(new RegExp("^"+prefix+"(?:os )?orcamentos (pendentes|aprovados|enviados)$"));
 if(m)return {kind:"budget",module:"Orçamentos",permission:"comercial.editar",filter:m[1]};
 m=q.match(new RegExp("^"+prefix+"(?:o )?estoque(?: de| do| da)?\\s+(.{2,100})$"));
 if(m)return {kind:"stock",module:"Estoque",permission:"estoque.visualizar",term:m[1]};
 m=q.match(new RegExp("^"+prefix+"(?:as )?contas vencidas$"));
 if(m)return {kind:"finance",module:"Financeiro",permission:"financeiro.visualizar"};
 return null;
}
export function internalQueryAllowed(q:InternalQuery,actor:{role:string;entitledModules?:string[]},can:(p:string)=>boolean){
 if(Array.isArray(actor.entitledModules)&&!actor.entitledModules.includes(q.module))return false;
 if(q.kind==="finance"&&/^(tecnico(?: de campo)?|prestador(?: de servico)?)$/.test(norm(actor.role)))return false;
 return can(q.permission);
}
function unique(input:Row[]){
 const counts=new Map<string,number>();for(const row of input){const id=norm(row.id);if(id)counts.set(id,(counts.get(id)||0)+1);}
 return input.filter(row=>norm(row.id)&&counts.get(norm(row.id))===1);
}
function list(title:string,input:Row[],line:(r:Row)=>string,module:string):InternalAnswer{
 const out=input.slice(0,10).map(r=>"• "+line(r));
 return {answer:[title+" ("+input.length+").",...out,...(input.length>10?["Mostrando os 10 primeiros. Abra o módulo para a lista completa."]:[])].join("\n"),module,count:input.length};
}
function orderRow(r:Row){return {status:str(r.status),date:str(r.date),tech:str(r.tech),checkInAt:str(r.checkInAt),checkOutAt:str(r.checkOutAt)};}
function orderLine(r:Row){return [safe(r.id),safe(r.client),safe(r.service),dateText(r.date),safe(r.time,"Sem horário"),safe(r.tech,"Sem técnico"),safe(r.status)].join(" • ");}
export function answerInternalQuery(q:InternalQuery,state:Row,now=new Date()):InternalAnswer{
 const modules=(state.moduleRecords||{}) as Record<string,unknown>;
 const today=agendaToday(now);
 if(q.kind==="agenda"||q.kind==="orders"||q.kind==="order"){
  if(!Array.isArray(state.serviceOrders))return {answer:"A fonte de ordens de serviço não está disponível."};
  const items=unique(rows(state.serviceOrders));
  if(q.kind==="order"){const exact=items.filter(r=>norm(r.id)===q.term);if(exact.length!==1)return {answer:"Não localizei essa OS entre os registros disponíveis para seu acesso.",module:q.module};return {answer:orderLine(exact[0]),module:q.module,recordId:str(exact[0].id),count:1};}
  const day=new Date(today+"T12:00:00Z");day.setUTCDate(day.getUTCDate()+(q.offset||0));const target=day.toISOString().slice(0,10);
  const filtered=items.filter(r=>!["rascunho","em elaboracao"].includes(norm(r.status))&& (q.kind==="agenda"?str(r.date)===target&&matchesServiceOrderFilter(orderRow(r),"Em aberto",today):matchesServiceOrderFilter(orderRow(r),q.filter||"Em aberto",today))).sort((a,b)=>(str(a.date)+str(a.time)).localeCompare(str(b.date)+str(b.time)));
  return list(q.kind==="agenda"?"Agenda de "+dateText(target):"OS "+norm(q.filter),filtered,orderLine,q.module);
 }
 if(q.kind==="customer"){
  if(!Array.isArray(state.customers))return {answer:"A fonte de clientes não está disponível."};
  const found=unique(rows(state.customers)).filter(r=>[r.name,r.tradeName,r.legalName,r.id].some(x=>norm(x).includes(q.term||"")));
  return list("Clientes localizados",found,r=>[safe(r.name),safe(r.id),safe(r.city,"Cidade não informada"),safe(r.status)].join(" • "),q.module);
 }
 const sourceModule=q.kind==="budget"?"Orçamentos":q.kind==="stock"?"Produtos":"Financeiro";
 if(!Array.isArray(modules[sourceModule]))return {answer:"Não há uma fonte de dados disponível para esta consulta com seu acesso.",module:q.module};
 const data=unique(rows(modules[sourceModule]));
 if(q.kind==="budget"){
  const wanted=q.filter==="aprovados"?["aprovado"]:q.filter==="enviados"?["enviado"]:["enviado","aguardando retorno","em negociacao"];
  return list("Orçamentos "+q.filter,data.filter(r=>wanted.includes(norm(r.status))),r=>[safe(r.id),safe(r.client||r.name),safe(r.status)].join(" • "),q.module);
 }
 if(q.kind==="stock"){
  const found=data.filter(r=>r.kind!=="Serviço"&&norm(r.status)!=="inativo"&&[r.id,r.name,r.sku].some(x=>norm(x).includes(q.term||"")));
  return list("Saldo cadastrado no catálogo (não é reserva nem saldo por obra)",found,r=>[safe(r.name),safe(r.id),typeof r.stockCurrent==="number"&&Number.isFinite(r.stockCurrent)?r.stockCurrent.toLocaleString("pt-BR")+" "+safe(r.unitOfMeasure,"unidade não informada"):"Saldo não informado"].join(" • "),q.module);
 }
 const overdue=data.filter(r=>["em aberto","aguardando aprovacao","vencida","paga parcialmente","recebida parcialmente"].includes(norm(r.status))&&validAgendaDate(str(r.date))&&str(r.date)<today);
 return list("Títulos com situação aberta e vencimento anterior a hoje (valor original, não saldo líquido)",overdue,r=>[safe(r.name||r.client),safe(r.transactionType),dateText(r.date),money(r.value),safe(r.status)].join(" • "),q.module);
}

/** Intent only: routes the text to a reversible, separately reviewed form. */
export function isInternalScheduleRequest(message:string){const q=norm(message);return /^(?:por favor,?\s+)?(?:agendar|agende|marcar|marque|programar|programe)(?:\s|$)/.test(q)||/^(?:por favor,?\s+)?(?:criar|crie|abrir|abra|nova|preparar|prepare)\s+(?:uma?\s+)?(?:o\.?s\.?|ordem de servico)(?:\s|$)/.test(q);}
