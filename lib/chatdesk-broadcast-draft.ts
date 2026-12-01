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
export type BroadcastAudienceRecord = {companyId:unknown;phone:unknown;optOut:unknown;marketingConsent?:unknown};
export type BroadcastAudiencePreview = {eligible:number|null;complete:boolean};

function recordedGrantTime(value:unknown,now:number) {
  if(typeof value!=="string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value))return false;
  const time=Date.parse(value);
  return Number.isFinite(time) && time<=now && new Date(time).toISOString().slice(0,19)===value.slice(0,19);
}

export function broadcastAudiencePreview(companyId:string,records:Iterable<BroadcastAudienceRecord>,now:number,complete:boolean):BroadcastAudiencePreview {
  if(!complete || !companyId || !Number.isFinite(now)) return {eligible:null,complete:false};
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
        if(item.status==="granted" && row.optOut===false && recordedGrantTime(item.recordedAt,now) && typeof item.evidenceId==="string" &&
          /^[A-Za-z0-9][A-Za-z0-9:_-]{3,127}$/.test(item.evidenceId))result.allowed=true;
      }
    }
    found.set(phone,result);
  }
  return {eligible:[...found.values()].filter(record=>record.allowed&&!record.blocked).length,complete:true};
}
