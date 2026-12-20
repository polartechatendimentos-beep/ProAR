import { normalizeWhatsAppPhone } from "./chatdesk-phone.ts";
import { digitsOnly, validCnpj, validCpf } from "./document-validation.ts";
import type { ActionRow } from "./chatdesk-actions.ts";

type Signal = "documento" | "email" | "telefone";
type Match = { signal: Signal; customers: { id: string; name: string }[]; size: number };
const validId=(v:unknown):v is string=>typeof v==="string"&&/^[#a-z0-9][a-z0-9._-]{0,95}$/i.test(v);
const string=(v:unknown)=>typeof v==="string"?v.trim():"";

export function customerIdentityPhones(row: ActionRow) {
 const phones=new Set<string>();
 for(const value of [row.whatsapp,row.phone,row.cellphone,row.mobile]) {
  const src=string(value);
  if(!src||!/^\+?[0-9 ().-]{8,30}$/.test(src))continue;
  try{phones.add(normalizeWhatsAppPhone(src));}catch{/* telefone não reconhecido */}
 }
 return [...phones];
}

export function customerIdentityReview(rows: readonly ActionRow[]) {
 const names=new Map<string,string>(), counts=new Map<string,number>();
 const candidates=new Map<Signal,Map<string,Set<string>>>([["documento",new Map()],["email",new Map()],["telefone",new Map()]]);
 const add=(signal:Signal,value:string,id:string)=>{
  const byValue=candidates.get(signal)!;
  if(!byValue.has(value))byValue.set(value,new Set());
  byValue.get(value)!.add(id);
 };
 for(const row of rows){
  if(!row||!validId(row.id))continue;
  const id=row.id;
  counts.set(id,(counts.get(id)||0)+1);
  names.set(id,[row.name,row.legalName,row.tradeName].map(string).find(Boolean)?.slice(0,120)||"Cliente");
  for(const value of [row.doc,row.cpf,row.cnpj,row.document]){
   const src=string(value);
   if(src&&/^[\d./ -]+$/.test(src)&&(validCpf(src)||validCnpj(src)))add("documento",digitsOnly(src),id);
  }
  const email=string(row.email).toLowerCase();
  if(email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))add("email",email,id);
  for(const phone of customerIdentityPhones(row))add("telefone",phone,id);
 }
 const repeatedIds=[...counts.values()].filter(n=>n>1).length;
 const affected=new Set<string>(), bySignal={documento:0,email:0,telefone:0}, sample:Match[]=[];
 for(const [signal,byValue] of candidates)for(const ids of byValue.values()){
  // Registros com ID duplicado são uma inconsistência separada, não identidades distintas.
  const distinct=[...ids].filter(id=>counts.get(id)===1);
  if(distinct.length<2)continue;
  bySignal[signal]++;
  distinct.forEach(id=>affected.add(id));
  if(sample.length<20)sample.push({signal,size:distinct.length,customers:distinct.sort().slice(0,6).map(id=>({id,name:names.get(id)!}))});
 }
 return {affected:affected.size,repeatedIds,bySignal,sample};
}
