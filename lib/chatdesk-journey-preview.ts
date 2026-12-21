import {normalizeWhatsAppPhone} from "./chatdesk-phone.ts";

export const journeyPriority=["recovery","postSale","maintenance","reactivation","loyalty"] as const;
export type JourneyKind=typeof journeyPriority[number];
type Candidate={phone:string};
/** Same identifier for local, formatted and international forms of a Brazilian WhatsApp number. */
export function journeyPhoneKey(phone:unknown):string|null {
 if(typeof phone!=="string"||phone.length>32||/[^+0-9 ()-]/.test(phone))return null;
 try{return normalizeWhatsAppPhone(phone);}catch{return null;}
}
export function journeyPreview(groups:Record<JourneyKind,readonly Candidate[]>,selected:JourneyKind|"all"){
 const seen=new Set<string>();
 const counts=journeyPriority.map(kind=>{
  const phones=new Set(groups[kind].map(row=>journeyPhoneKey(row.phone)).filter(phone=>phone!==null));
  let unique=0,overlap=0;
  if(selected==="all"||selected===kind)for(const phone of phones){if(seen.has(phone))overlap++;else{seen.add(phone);unique++;}}
  return {kind,candidates:phones.size,unique,overlap};
 });
 return {counts,total:seen.size,overlap:counts.reduce((sum,row)=>sum+row.overlap,0)};
}
