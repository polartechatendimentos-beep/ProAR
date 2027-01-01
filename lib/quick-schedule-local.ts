import {agendaToday,shiftAgendaDate,validAgendaDate,closedAgendaOrder} from "./agenda-calendar.ts";
import {mentionsMultipleVisitSlots} from "./chatdesk-voice.ts";
import {exploreOrderSchedule,employeeScheduleProblem} from "./order-schedule-validation.ts";

const fold=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const cleanup=(value:string,max=180)=>value.replace(/^[\s,;:–—-]+|[\s,;:.!?–—-]+$/g,"").slice(0,max).trim()||null;
const weekdays=["domingo","segunda","terca","quarta","quinta","sexta","sabado"];
const dateWords="(?:hoje|amanha|domingo|segunda|terca|quarta|quinta|sexta|sabado)";
const dayToken=new RegExp(`\\b${dateWords}(?:[- ]feira)?(?:\\s+que vem)?\\b`,"g");
const hours=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
const spTime=(date:Date)=>new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(date);
export const QUICK_SCHEDULE_DURATION=120; // Same initial duration as the OS review.
export type QuickSlot={date:string;time:string;tech:string};
export class QuickScheduleInputError extends Error {}
/** Reject task fragments, not real client names. A missing name is safer than a guessed one. */
export function isQuickClientName(value:unknown):value is string{
 if(typeof value!=="string")return false;
 const name=value.trim(),normalized=fold(name);
 return name.length>=2&&name.length<=180&&/^[\p{L}][\p{L}\p{N} .&'’()-]*$/u.test(name)&&!/\b(?:visita|visitar|orcamento|cotacao|vistoria|agendar|agendamento|marcar|instalacao|instalar|manutencao|higienizacao|limpeza|retirada|remocao|desinstalacao|servico|atendimento|horario|amanha|hoje|cliente|rua|avenida|ar condicionado)\b/.test(normalized)&&!/\b(?:para|com|de|do|da|em)$/.test(normalized);
}
function serviceFirstClient(text:string,start:number,end:number){
 const segment=text.slice(start,end);
 const explicit=/(?:^|[,;]\s*|\s)\b(?:cliente|nome(?: do cliente)?)\s*[:=-]\s*([^,;]+?)(?=\s+(?:as|dia|em)\b|[,;]|$)/iu.exec(segment);
 if(explicit&&isQuickClientName(explicit[1].trim()))return explicit[1].trim();
 // A comma-delimited, name-like segment after service details is a suggestion only.
 const parts=segment.split(/[,;]/).slice(1).map(part=>part.trim().replace(/\s+(?:dia|às|as|para)\s+.*$/iu,"").trim());
 return parts.find(part=>/^[\p{L}]+(?:\s+[\p{L}.'’-]+){1,5}$/u.test(part)&&isQuickClientName(part)&&!/^(?:bairro|cidade|bloco|apto|apartamento|numero|número|segunda|terça|quarta|quinta|sexta|sábado|domingo)\b/iu.test(part))||null;
}
/** Detect Brazilian phone formats, without taking CPF/CNPJ, CEP or house numbers for phones. */
function quickSchedulePhone(value:string){
 const pattern=/(?<![\p{L}\p{N}./-])(?:(?:telefone|tel\.?|celular|whatsapp|whats|fone)\s*[:=-]?\s*)?((?:\+?55[\s-]*)?(?:\(\s*[1-9]\d\s*\)|[1-9]\d)[\s-]*(?:9\d{4}|[2-5]\d{3})[\s-]?\d{4})(?![\p{L}\p{N}/-])/giu;
 for(const match of value.matchAll(pattern)){
  const index=match.index??0;
  const preceding=value.slice(Math.max(0,index-40),index);
  if(/\b(?:cpf|cnpj|cep|rg|documento|inscri[cç][aã]o|protocolo)\s*[:=-]?\s*$/iu.test(preceding))continue;
  const digits=match[1].replace(/\D/g,"").replace(/^55(?=\d{10,11}$)/,"");
  if(!/^[1-9]\d(?:9\d{8}|[2-5]\d{7})$/.test(digits))continue;
  const legacyFormatted=/^(?:\+?55\s+)?(?:\(\d{2}\)|\d{2})[\s-]+\d{4,5}[\s-]?\d{4}$/.test(match[1]);
  return {index,formatted:legacyFormatted?match[1]:"("+digits.slice(0,2)+") "+digits.slice(2,-4)+"-"+digits.slice(-4)};
 }
 return null;
}
export function parseQuickSchedule(text:string,now=new Date()){
 const value=text.replace(/\s+/g," ").trim(), lower=fold(value), today=agendaToday(now);
 if(/\b(?:reagend\w+|remarc\w+|alterar (?:a )?data|cancel\w+|os-\d+)\b/.test(lower))throw new QuickScheduleInputError("Para alterar uma visita, abra a OS existente na Agenda.");
 const explicitDates=[...lower.matchAll(/\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/g)];
 const relative=[...lower.matchAll(dayToken)];
 if(mentionsMultipleVisitSlots(lower)||explicitDates.length+relative.length>1||/\b(?:duas visitas|duas ordens|em (?:dois|2) dias|em seguida.*(?:instal|retir|remov)|(?:retir|remov|desinstal)\w*\b.*\b(?:instalacao|instalar))\b/.test(lower))
  throw new QuickScheduleInputError("Separe a solicitação em uma visita por vez e revise cada OS.");
 let date:string|null=null;
 if(explicitDates.length){
  const raw=explicitDates[0][0];
  if(/^\d{4}-/.test(raw))date=raw;
  else {const [day,month,year]=raw.split("/");date=`${year?(year.length===2?"20"+year:year):today.slice(0,4)}-${month.padStart(2,"0")}-${day.padStart(2,"0")}`;}
 }else if(relative.length){
  const word=relative[0][0].split(/[- ]/)[0];
  if(word==="hoje"||word==="amanha")date=shiftAgendaDate(today,word==="hoje"?0:1);
  else {const dow=new Date(today+"T12:00:00Z").getUTCDay();const delta=(weekdays.indexOf(word)-dow+7)%7;date=delta===0&&!/que vem|proxim/.test(lower)?null:shiftAgendaDate(today,delta||7);}
 }
 const uncertainDate=Boolean(date&&(!validAgendaDate(date)||date<today))||Boolean(relative.length&&!date);
 if(uncertainDate)date=null;
 const timePattern=/\b(?:as\s+(\d{1,2})(?:[:h](\d{0,2}))?\b|(\d{1,2})(?::(\d{2})|h(\d{0,2}))\b)/;
 const timeToken=timePattern.exec(lower);
 const flexibleToken=/\b(?:horario\s+(?:aleatorio|livre|flexivel|disponivel|qualquer)|qualquer\s+(?:horario|hora)|sem\s+preferencia\s+de\s+horario)\b/.exec(lower);
 const flexibleTime=Boolean(flexibleToken&&!timeToken);
 let time=timeToken?`${(timeToken[1]||timeToken[3]).padStart(2,"0")}:${(timeToken[2]||timeToken[4]||timeToken[5]||"00").padStart(2,"0")}`:null;
 if(time&&!hours.test(time))time=null;
 const serviceToken=/\b(orcamento|cotacao|vistoria|instalacao|instalar|higienizacao|higienizar|limpeza|manutencao|remocao|remover|retirada|desinstalacao|desinstalar|pmoc|visita tecnica|(?:(?:o\s+)?ar[ -]condicionado\s+)?nao (?:esta )?(?:gelando|funcionando|ligando|refrigerando)|(?:(?:o\s+)?ar[ -]condicionado\s+)?nao (?:funciona|liga|gela|refrigera)|parou de funcionar|pingando|verificar\s+(?:o\s+)?ar[ -]condicionado|vazamento|vazando)\b/.exec(lower);
 const service=serviceToken?(/orcamento|cotacao|vistoria|visita tecnica/.test(serviceToken[0])?"Vistoria / orçamento":/instal/.test(serviceToken[0])&&!/desinstal/.test(serviceToken[0])?"Instalação":/higien|limpeza/.test(serviceToken[0])?"Higienização":/remo|retir|desinstal/.test(serviceToken[0])?"Remoção":serviceToken[0]==="pmoc"?"PMOC":"Manutenção corretiva"):null;
 const streetToken=/\b(?:rua|r\.|avenida|av\.?|alameda|al\.|travessa|trav\.|estrada|rodovia|rod\.|pra[cç]a)\s+[^;–—!?]{2,250}/i.exec(value);
 const phoneMatch=quickSchedulePhone(value);
 const addressEnd=streetToken?Math.min(...[serviceToken?.index,explicitDates[0]?.index,relative[0]?.index,timeToken?.index,phoneMatch?.index,value.length].filter((idx):idx is number=>typeof idx==="number"&&idx>streetToken.index)):0;
 const addressContext=streetToken?value.slice(streetToken.index,addressEnd).replace(/[\s,;•–—-]+$/g,""):"";
 const addressChunk=addressContext.split(/\s+[-–—]\s+|[,•;]\s*(?=(?:bairro|cidade(?:\/uf)?|cep)\b)/i)[0].trim();
 const streetMatch=/^(.*?)(?:,\s*|\s+)(?:(?:n(?:[º°o]|\.)?|n[uú]mero)\s*[:.]?\s*)?(\d{1,6}[a-z]?)(?=\s*(?:[,•;.]|$))/i.exec(addressChunk);
 const street=cleanup(streetMatch?.[1]||addressChunk)?.replace(/^r\.\s+/i,"Rua ").replace(/^av\.?\s+/i,"Avenida ")||null;
 const addressTail=streetMatch?cleanup(addressChunk.slice(streetMatch[0].length),100):null;
 const zipCode=addressContext.match(/\b(\d{5}-?\d{3})\b/)?.[1]?.replace(/^(\d{5})(\d{3})$/,"$1-$2")||null;
 const state=addressContext.match(/(?:[,/\s-])\s*(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)(?=\s*(?:[,•;/-]|$))/i)?.[1]?.toUpperCase()||null;
 let neighborhood=cleanup(/(?:^|[,•;]\s*|\s+-\s+)bairro\s*[:.]?\s*([^,•;]+?)(?=\s+(?:cidade(?:\/uf)?|(?:as|às)\s+\d)\b|[,•;]|$)/iu.exec(addressContext)?.[1]||"");
 let city=cleanup(/(?:^|[,•;]\s*|\s+-\s+)cidade(?:\/uf)?\s*[:.]?\s*([^,•;]+?)(?=\s+(?:as|às)\s+\d|[,•;]|$)/iu.exec(addressContext)?.[1]||"");
 // Recognize address text copied from maps, including a missing space between subdivision and city.
 const subdivision=/(?:^|[,\s-])(?:lot\.|loteamento|jd\.|jardim|vl\.|vila)\s+(.+?)(?=\s+-\s+|[,•;]|$)/iu.exec(addressContext);
 if(subdivision&&!neighborhood){
   const raw=subdivision[0].replace(/^[,\s-]+/,"").trim();
   const joined=state&&!city?/(^.*[a-zà-ÿ])([A-ZÀ-Ý][a-zà-ÿ]+(?:\s+[A-ZÀ-Ý][a-zà-ÿ]+)*)$/u.exec(raw):null;
   neighborhood=cleanup((joined?.[1]||raw).replace(/^lot\.\s*/i,"Loteamento ").replace(/^jd\.\s*/i,"Jardim ").replace(/^vl\.\s*/i,"Vila "));
   if(joined)city=cleanup(joined[2]);
 }
 if(city&&state)city=city.replace(new RegExp("\\s*[/\\-]\\s*"+state+"$","i"),"").trim();
 let prefix=lower.match(/^(?:agendar|agende|marcar|marque|cliente)(?:\s*[,;:=-]\s*|\s+)(?:para\s+)?/)?.[0].length||0;
 // The customer may come after the requested date/time instead of before it.
 const schedulingTokens=[explicitDates[0],relative[0],timeToken,flexibleToken].filter(token=>token!=null);
 for(let i=0;i<4;i++){
  const gap=lower.slice(prefix).match(/^[\s,;:–—-]*(?:(?:para|com|cliente)\s+)?/)?.[0].length||0;
  const start=prefix+gap;
  const token=schedulingTokens.find(item=>item.index===start);
  if(!token){prefix=start;break;}
  prefix=start+token[0].length;
 }
 const boundaries=[serviceToken?.index,streetToken?.index,explicitDates[0]?.index,relative[0]?.index,timeToken?.index,flexibleToken?.index,phoneMatch?.index].filter((idx):idx is number=>typeof idx==="number"&&idx>=prefix);
 const nameParts=value.slice(prefix,boundaries.length?Math.min(...boundaries):undefined).split(/\s+[-–—]\s+|[;,]/);
 const nameSegment=nameParts[0].replace(/\s+(?:para|p\/|com)$/i,"");
 // A named facility is a visit reference, not a guessed street or customer.
 const namedSite=nameParts.slice(1).map(part=>cleanup(part)).find(part=>part&&/^(?:cemiterio|escola|creche|ubs|upa|unidade|posto|secretaria|departamento|hospital|clinica|loja|predio|sede| posto de saude)\b/.test(fold(part)))||null;
 // Keep the contact's role and organization separate from the person's name.
 const roleMatch=/\s+(porteir[oa]|recepcionista|gerente|síndic[oa]|sindic[oa]|responsável|responsavel|encarregad[oa]|zelador[a]?)(?:\s+(?:(?:da|do|de)\s+)?(.+))?$/iu.exec(nameSegment);
 const candidate=cleanup(roleMatch?nameSegment.slice(0,roleMatch.index):nameSegment);
 const name=isQuickClientName(candidate)?candidate:serviceToken?serviceFirstClient(value,serviceToken.index+serviceToken[0].length,Math.min(...[streetToken?.index,explicitDates[0]?.index,relative[0]?.index,timeToken?.index,phoneMatch?.index,value.length].filter((idx):idx is number=>typeof idx==="number"&&idx>serviceToken.index))):null;
 const contactRole=cleanup(roleMatch?.[1]||"");
 const organization=cleanup(roleMatch?.[2]||"");
 const symptom=Boolean(serviceToken&&/\b(?:nao|parou|pingando|vazando|vazamento)\b/.test(serviceToken[0]));
 const serviceNotes=serviceToken?cleanup(value.slice(serviceToken.index+(symptom?0:serviceToken[0].length),Math.min(...[streetToken?.index,explicitDates[0]?.index,relative[0]?.index,timeToken?.index,flexibleToken?.index,phoneMatch?.index,value.length].filter((idx):idx is number=>typeof idx==="number"&&idx>serviceToken.index))),400):null;
 const notes=cleanup([namedSite?"Local informado: "+namedSite:null,serviceNotes,contactRole?[name,contactRole,organization].filter(Boolean).join(" • "):null].filter(Boolean).join(" • "),400);
 return {
  fields:{client:{contactRole,organization,name:isQuickClientName(name)?name:null,phone:phoneMatch?.formatted||null},
   address:{street,number:streetMatch?.[2]||null,neighborhood,city,state,zipCode,complement:addressTail},
   appointment:{service,equipment:serviceNotes?.match(/\b(?:dois|duas|tr[eê]s|\d+)\s+(?:ar(?:es)?(?:[ -]condicionado[s]?)?|aparelhos?|splits?)\b/i)?.[0]||null,date,time,technician:null,urgency:/\burgente\b/.test(lower)?"Urgente":null,notes}},
  uncertainDate,flexibleTime,locationName:namedSite,
 };
}
export type QuickFields=ReturnType<typeof parseQuickSchedule>["fields"];

type Row=Record<string,unknown>;
const clockMinutes=(value:string)=>hours.test(value)?Number(value.slice(0,2))*60+Number(value.slice(3)):-1;
const formatTime=(minutes:number)=>[Math.floor(minutes/60),minutes%60].map(v=>String(v).padStart(2,"0")).join(":");
export function candidateQuickSlots(orders:Row[],staff:Row[],date:string,requestedTime:string|null,now=new Date(),duration=QUICK_SCHEDULE_DURATION,maxResults=4):QuickSlot[]{
 const today=agendaToday(now), dow=new Date(date+"T12:00:00Z").getUTCDay();
 if(!Number.isInteger(duration)||duration<15||duration>480||!validAgendaDate(date)||date<today||(dow===0||dow===6)||(!staff.length))return [];
 const current=clockMinutes(spTime(now)), result:QuickSlot[]=[];
 const activeStaff=staff.filter(row=>typeof row.id==="string"&&typeof row.name==="string"&&String(row.name).trim()&&/^ativ[oa]$/.test(fold(String(row.status||"").trim())));
 const staffRows=activeStaff.filter(row=>/tecnic|instalad|mecanic|refriger|campo/.test(fold(String(row.employeeRole||row.category||row.accessProfile||""))));
 for(const employee of staffRows){
  const tech=String(employee.name).trim();
  if(activeStaff.filter(row=>fold(String(row.name).trim())===fold(tech)).length!==1)continue;
  const start=clockMinutes(String(employee.workdayStart||"")),end=clockMinutes(String(employee.workdayEnd||""));
  if(start<0||end<=start)continue;
  if(orders.some(row=>row.date===date&&!closedAgendaOrder({status:String(row.status||"")} as Parameters<typeof closedAgendaOrder>[0])&&!/rascunho/i.test(String(row.status||""))&&
    (row.employeeId===employee.id||row.techId===employee.id||fold(String(row.tech||"").trim())===fold(tech))&&clockMinutes(String(row.time||""))<0))continue;
  const min=requestedTime?clockMinutes(requestedTime):Math.ceil(Math.max(start,date===today?current+1:0)/30)*30;
  for(let slot=min;slot>=start&&slot+duration<=end;slot+=30){
   if((date!==today||slot>current)&&!employeeScheduleProblem(employee,date,formatTime(slot),duration,true)&&!exploreOrderSchedule(orders,staff,{date,time:formatTime(slot),tech,durationMinutes:duration}).overlaps.length)
    result.push({date,time:formatTime(slot),tech});
   if(requestedTime||result.filter(item=>item.tech===tech).length>=3)break;
  }
 }
 return result.sort((a,b)=>a.time.localeCompare(b.time)||a.tech.localeCompare(b.tech,"pt-BR")).slice(0,Number.isInteger(maxResults)&&maxResults>=1?Math.min(maxResults,100):4);
}
