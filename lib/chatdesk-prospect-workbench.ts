import {normalizeProspect} from "./chatdesk-prospect.ts";
import {prospectPriority,type ProspectLead,type ProspectPlan} from "./chatdesk-prospect-plans.ts";
import {canPrepareSdr,sdrServices} from "./chatdesk-prospect-sdr.ts";
import {prospectBlockKeys} from "./chatdesk-prospect-campaign.ts";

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

/** Fila exclusivamente consultiva. Não concede consentimento, altera contatos nem mescla empresas. */
export const prospectTriageOptions=[
 {key:"duplicidade",label:"Possíveis duplicidades",hint:"Confira unidades ou contatos compartilhados",tone:"amber"},
 {key:"semCanal",label:"Sem canal comercial",hint:"Conferir telefone ou e-mail",tone:"blue"},
 {key:"revisar",label:"A revisar",hint:"Validar dados e qualificação",tone:"amber"},
 {key:"preparar",label:"Preparar abordagem",hint:"Rascunho individual, sem envio",tone:"purple"},
 {key:"rascunho",label:"Rascunho preparado",hint:"Revisar antes de utilizar",tone:"green"},
 {key:"excluido",label:"Não contatar / descartadas",hint:"Fora dos próximos contatos",tone:"red"},
] as const;
export type ProspectTriageKey=(typeof prospectTriageOptions)[number]["key"];
export type ProspectTriageRow={bucket:ProspectTriageKey;reason:string;duplicate:boolean;blocked:boolean};
function prospectIdentityKeys(lead:ProspectLead){
 const keys=prospectBlockKeys(lead);
 const name=normalizeProspect(lead.name),city=normalizeProspect(lead.city);
 if(name&&city&&city!==normalizeProspect("Município a conferir"))keys.push("name-city:"+JSON.stringify([name,city]));
 return keys;
}
export function prospectTriage(leads:readonly ProspectLead[],channels:{email:boolean;whatsapp:boolean}):Map<string,ProspectTriageRow>{
 const groups=new Map<string,Set<string>>();

 const blockedKeys=new Set(leads.filter(l=>l.contact?.review==="nao_contatar").flatMap(prospectBlockKeys));
 for(const lead of leads)for(const key of prospectIdentityKeys(lead)){const ids=groups.get(key)||new Set<string>();ids.add(lead.id);groups.set(key,ids);}
 return new Map(leads.map(lead=>{
  const duplicate=prospectIdentityKeys(lead).some(key=>(groups.get(key)?.size||0)>1);
  const blocked=lead.contact?.review==="nao_contatar"||prospectBlockKeys(lead).some(key=>blockedKeys.has(key));
  const review=(bucket:ProspectTriageKey,reason:string):[string,ProspectTriageRow]=>[lead.id,{bucket,reason,duplicate,blocked}];
  if(blocked)return review("excluido","Bloqueio nesta pesquisa ou canal compartilhado com registro bloqueado.");
  if(lead.status==="descartado")return review("excluido","Empresa descartada pelo operador.");
  if(duplicate)return review("duplicidade","Nome e município ou canal comercial coincidente. Confira se são unidades distintas.");
  const hasChannel=Boolean((channels.email&&lead.contact?.email)||(channels.whatsapp&&lead.contact?.phone));
  if(!hasChannel)return review("semCanal","Nenhum telefone ou e-mail disponível nos canais selecionados.");
  if(lead.status!=="qualificado"||lead.contact?.review!=="revisado")return review("revisar","Revise a ficha comercial e qualifique a empresa.");
  if(lead.sdrDraft){
   const ch=lead.sdrDraft.channel;
   if(channels[ch]&&canPrepareSdr(lead,ch))return review("rascunho","Abordagem existente; revisão da campanha e autorização ainda necessárias.");
   return review("revisar","O canal da abordagem existente precisa ser revisto.");
  }
  return review("preparar","Ficha revisada e empresa qualificada. Prepare um rascunho, sem enviar.");
 }));
}

/** Cada linha permanece vinculada à sua pesquisa original. Identidade coincidente é um alerta, não uma fusão. */
export type ProspectPortfolioFilter="todos"|"recorrente"|"bloqueado"|"qualificado"|"revisar"|"fora";
export type ProspectPortfolioRow={key:string;plan:ProspectPlan;lead:ProspectLead;relatedPlans:number;blocked:boolean;outsideRadius:boolean};
export function prospectPortfolio(plans:readonly ProspectPlan[]):ProspectPortfolioRow[]{
 const byIdentity=new Map<string,Set<string>>();
 const blockedKeys=new Set<string>();
 for(const plan of plans)for(const lead of plan.leads){
  for(const key of prospectIdentityKeys(lead)){const planIds=byIdentity.get(key)||new Set<string>();planIds.add(plan.id);byIdentity.set(key,planIds);}
  if(lead.contact?.review==="nao_contatar")for(const key of prospectBlockKeys(lead))blockedKeys.add(key);
 }
 return plans.flatMap(plan=>plan.leads.map(lead=>{
  const related=new Set<string>();
  for(const key of prospectIdentityKeys(lead))for(const id of byIdentity.get(key)||[])if(id!==plan.id)related.add(id);
  return {key:JSON.stringify([plan.id,lead.id]),plan,lead,relatedPlans:related.size,blocked:lead.contact?.review==="nao_contatar"||prospectBlockKeys(lead).some(key=>blockedKeys.has(key)),outsideRadius:lead.distance>plan.radius};
 }));
}
export function prospectPortfolioMatches(row:ProspectPortfolioRow,query:string,filter:ProspectPortfolioFilter){
 const {plan,lead}=row;
 const terms=normalizeProspect(query).split(" ").filter(Boolean);
 if(terms.length){
  const fields=normalizeProspect([plan.name,plan.segment,plan.city,lead.name,lead.city,lead.contact?.phone,lead.contact?.email].filter(Boolean).join(" "));
  if(!terms.every(term=>fields.includes(term)))return false;
 }
 switch(filter){
  case "recorrente":return row.relatedPlans>0;
  case "bloqueado":return row.blocked;
  case "fora":return row.outsideRadius;
  case "qualificado":return !row.blocked&&!row.outsideRadius&&lead.status==="qualificado"&&lead.contact?.review==="revisado";
  case "revisar":return !row.blocked&&!row.outsideRadius&&lead.status!=="descartado"&&(lead.status!=="qualificado"||lead.contact?.review!=="revisado");
  default:return true;
 }
}
