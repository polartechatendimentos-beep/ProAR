import {normalizeProspect} from "./chatdesk-prospect.ts";
import {prospectPriority,type ProspectLead} from "./chatdesk-prospect-plans.ts";
import {sdrServices} from "./chatdesk-prospect-sdr.ts";

export const prospectQuickSegments = [
 {segment:"Clínicas médicas",service:sdrServices[0],focus:"Conforto de pacientes e continuidade da operação"},
 {segment:"Clínicas odontológicas",service:sdrServices[0],focus:"Climatização das salas de atendimento"},
 {segment:"Drogarias",service:sdrServices[4],focus:"Manutenção recorrente dos equipamentos"},
 {segment:"Supermercados",service:sdrServices[4],focus:"Conforto de clientes e equipe"},
 {segment:"Academias",service:sdrServices[1],focus:"Conforto térmico durante as atividades"},
] as const;
export type ProspectQuickSegment=(typeof prospectQuickSegments)[number]["segment"];
export type ProspectDataFilter="todos"|"comDados"|"semDados"|"comTelefone"|"comEmail";
export function prospectHasContact(lead:ProspectLead){return Boolean(lead.contact?.website||lead.contact?.phone||lead.contact?.email);}
export function prospectWorkbenchMatches(lead:ProspectLead,query:string,data:ProspectDataFilter){
 const terms=normalizeProspect(query).split(" ").filter(Boolean);
 const fields=[lead.name,lead.city,lead.contact?.website,lead.contact?.email,lead.contact?.phone].filter(Boolean).join(" ");
 const match=terms.every(term=>normalizeProspect(fields).includes(term));
 if(!match)return false;
 if(data==="comDados")return prospectHasContact(lead);
 if(data==="semDados")return !prospectHasContact(lead);
 if(data==="comTelefone")return Boolean(lead.contact?.phone);
 if(data==="comEmail")return Boolean(lead.contact?.email);
 return true;
}
export function prospectQuickDraft(companyName:string,segment:ProspectQuickSegment){
 const preset=prospectQuickSegments.find(item=>item.segment===segment);
 if(!preset)throw Error("Segmento inválido.");
 return {service:preset.service,draft:"Olá, tudo bem? Somos da "+(companyName.trim()||"nossa empresa")+". Oferecemos "+preset.service.toLowerCase()+" para "+segment.toLowerCase()+". Nosso foco é "+preset.focus.charAt(0).toLowerCase()+preset.focus.slice(1)+". Podemos encaminhar uma apresentação comercial? Caso prefira não receber novas comunicações, basta nos informar."};
}
export function prospectWorkbenchCounts(leads:readonly ProspectLead[]){
 return {total:leads.length,qualified:leads.filter(l=>l.status==="qualificado"&&l.contact?.review!=="nao_contatar").length,withData:leads.filter(prospectHasContact).length,pending:leads.filter(l=>!l.contact||l.contact.review==="pendente").length,blocked:leads.filter(l=>l.contact?.review==="nao_contatar").length};
}

/** Excel-friendly export. Text is protected against spreadsheet formula interpretation. */
function csvCell(value:string|number){
 const text=String(value);
 const safe=typeof value==="string"&&/^[\s\uFEFF]*[=+\-@\t\r\n]/.test(text)?"'"+text:text;
 return '"'+safe.replace(/"/g,'""')+'"';
}
export function prospectWorkbenchCsv(leads:readonly ProspectLead[]){
 const header=["Empresa","Município","Distância km (linha reta)","Qualificação","Prioridade","Telefone público","E-mail público","Site","Origem","Revisão (não é autorização)"];
 const rows=leads.map(l=>[l.name,l.city,Number.isFinite(l.distance)?l.distance.toLocaleString("pt-BR",{maximumFractionDigits:2}):"",l.status,prospectPriority(l).label,l.contact?.phone||"",l.contact?.email||"",l.contact?.website||"",l.source,l.contact?.review||"pendente"]);
 return "\uFEFF"+[header,...rows].map(row=>row.map(csvCell).join(";")).join("\r\n");
}

/** Repeated searches enrich only the very same source record, never reviewed/blocked contacts. */
export function fillPendingProspectContact(lead:ProspectLead,incoming:ProspectLead):ProspectLead{
 if(lead.id!==incoming.id||lead.source!==incoming.source||!incoming.contact||incoming.contact.review!=="pendente")return lead;
 const old=lead.contact;
 if(old&&(old.review!=="pendente"||old.source&&old.source!==incoming.contact.source))return lead;
 if(!old)return {...lead,contact:incoming.contact};
 const contact={...old,source:old.source||incoming.contact.source,website:old.website||incoming.contact.website,phone:old.phone||incoming.contact.phone,email:old.email||incoming.contact.email};
 return {...lead,contact};
}
