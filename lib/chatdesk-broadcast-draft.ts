import { chatSectors,chatStages,type ChatSector,type ChatStage } from "./chatdesk-local.ts";
import { normalizeWhatsAppPhone } from "./chatdesk-phone.ts";

export const MAX_BROADCAST_DRAFT_LENGTH=1000;

/** Explicit, documented acceptance of promotional WhatsApp messages only.
 * Existing transactional consent and ordinary conversations do not qualify. */
export type BroadcastConsent = {
  channel: "whatsapp";
  purpose: "marketing";
  status: "granted"|"revoked";
  recordedAt: string;
  evidenceId: string;
};
export type BroadcastAudienceRecord = {companyId:unknown;phone:unknown;optOut:unknown;marketingConsent?:unknown;sector?:unknown;stage?:unknown};
export type BroadcastAudiencePreview = {eligible:number|null;complete:boolean};
export type BroadcastSegment={sector?:ChatSector;stage?:ChatStage};
export function parseBroadcastSegment(sector:unknown,stage:unknown):BroadcastSegment{
  if(sector!==null&&sector!==undefined&&sector!==""&&!chatSectors.includes(sector as ChatSector))throw Error("Setor inválido.");
  if(stage!==null&&stage!==undefined&&stage!==""&&!chatStages.includes(stage as ChatStage))throw Error("Etapa inválida.");
  return {...(sector?{sector:sector as ChatSector}:{}),...(stage?{stage:stage as ChatStage}:{})};
}
export const broadcastDraftTemplates=[
  {title:"Higienização preventiva",text:"Olá! A manutenção preventiva ajuda a conservar seu ar-condicionado. Gostaria de saber mais sobre nosso serviço de higienização? Se não quiser receber estas mensagens, responda PARAR."},
  {title:"Revisão de climatização",text:"Olá! Estamos oferecendo avaliações de climatização para quem deseja planejar a manutenção dos equipamentos. Quer conversar com nossa equipe? Se não quiser receber estas mensagens, responda PARAR."},
  {title:"PMOC empresarial",text:"Olá! Nossa equipe pode ajudar no planejamento de manutenção e PMOC da sua empresa. Gostaria de informações? Se não quiser receber estas mensagens, responda PARAR."},
] as const;

function recordedGrantTime(value:unknown,now:number) {
  if(typeof value!=="string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value))return false;
  const time=Date.parse(value);
  return Number.isFinite(time) && time<=now && new Date(time).toISOString().slice(0,19)===value.slice(0,19);
}

export function broadcastAudiencePreview(companyId:string,records:Iterable<BroadcastAudienceRecord>,now:number,complete:boolean,segment:BroadcastSegment={}):BroadcastAudiencePreview {
  if(!complete || !companyId || !Number.isFinite(now)) return {eligible:null,complete:false};
  const filter=parseBroadcastSegment(segment.sector,segment.stage);
  const found=new Map<string,{allowed:boolean;blocked:boolean}>();
  for(const row of records){
    if(row.companyId!==companyId || typeof row.phone!=="string" || row.phone.length>32 || /[^+0-9 ()-]/.test(row.phone))continue;
    let phone:string;
    try{phone=normalizeWhatsAppPhone(row.phone);}catch{continue;}
    const result=found.get(phone)??{allowed:false,blocked:false};
    const consent=row.marketingConsent;
    if(row.optOut===true) result.blocked=true;
    if(consent && typeof consent==="object" && !Array.isArray(consent)){
      const item=consent as Partial<BroadcastConsent>;
      if(item.channel==="whatsapp" && item.purpose==="marketing"){
        // Explicit revocation vetoes any duplicate even if legacy evidence is incomplete.
        if(item.status==="revoked")result.blocked=true;
        if(item.status==="granted" && row.optOut===false && (!filter.sector||row.sector===filter.sector) && (!filter.stage||row.stage===filter.stage) && recordedGrantTime(item.recordedAt,now) && typeof item.evidenceId==="string" &&
          /^[A-Za-z0-9][A-Za-z0-9:_-]{3,127}$/.test(item.evidenceId))result.allowed=true;
      }
    }
    found.set(phone,result);
  }
  return {eligible:[...found.values()].filter(record=>record.allowed&&!record.blocked).length,complete:true};
}
