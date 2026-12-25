export const PUSH_DEVICE_LIMIT=2;
export type PushSlotLease={actor:string;endpoint:string;until:number};
export type PushSlot<T extends PushSlotLease=PushSlotLease>={slot:number;lease:T|null};
export type PushSlotChoice={slot:number;status:"renew"|"new"}|{status:"occupied"|"full"};
export function pushSlotStorageId(base:string,slot:number){
 if(slot!==0&&slot!==1)throw Error("Inscrição inválida");
 return slot===0?base:base+":device-2";
}
export function choosePushSlot(slots:readonly PushSlot[],actor:string,endpoint:string,now:number):PushSlotChoice{
 const same=slots.filter(row=>row.lease?.endpoint===endpoint);
 if(same.length>1)return {status:"occupied"};
 const existing=same[0];
 if(existing&&existing.lease){
  if(existing.lease.until>now&&existing.lease.actor!==actor)return {status:"occupied"};
  return {slot:existing.slot,status:existing.lease.actor===actor?"renew":"new"};
 }
 const free=slots.find(row=>!row.lease||row.lease.until<=now);
 return free?{slot:free.slot,status:"new"}:{status:"full"};
}
export function activePushSlots<T extends PushSlotLease>(slots:readonly PushSlot<T>[],actor:string,now:number){
 return slots.filter(row=>row.lease?.actor===actor&&row.lease.until>now);
}

export const PUSH_LEASE_HOURS=[1,4,8] as const;
export type PushLeaseHours=typeof PUSH_LEASE_HOURS[number];
export function pushLeaseHours(value:unknown):PushLeaseHours{
 if(value===undefined)return 1;
 if(value===1||value===4||value===8)return value;
 throw Error("Escolha 1, 4 ou 8 horas.");
}
export function pushLeaseExpiry(now:number,sessionUntil:number,hours:unknown){
 if(!Number.isFinite(now)||!Number.isFinite(sessionUntil)||sessionUntil<=now)throw Error("Sessão expirada.");
 return Math.min(now+pushLeaseHours(hours)*3600000,sessionUntil);
}

export const PUSH_DEVICE_LABELS=["Celular","Computador","Tablet","Outro"] as const;
export type PushDeviceLabel=typeof PUSH_DEVICE_LABELS[number];
/** Only fixed device labels; never collect user-agent strings or arbitrary sensitive names. */
export function pushDeviceLabel(value:unknown):PushDeviceLabel{
 return typeof value==="string"&&(PUSH_DEVICE_LABELS as readonly string[]).includes(value)?value as PushDeviceLabel:"Outro";
}
