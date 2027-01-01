import { normalizeWhatsAppPhone } from "./chatdesk-phone.ts";
type Contact = { phone?: string; whatsapp?: string; status?: string };
export function hasUsablePhone(value?: string): boolean {
  if (!value?.trim() || !/^[+\d\s().-]+$/.test(value)) return false;
  try { normalizeWhatsAppPhone(value); return true; } catch { return false; }
}
export function contactReviewRequired(customer: Contact): boolean {
  return customer.status === "Ativo" && !hasUsablePhone(customer.phone) && !hasUsablePhone(customer.whatsapp);
}

type ContactSource={phone?:unknown;whatsapp?:unknown;id?:unknown;name?:unknown;status?:unknown};
type ReviewCustomer=ContactSource&{id:string;status?:string;contacts?:readonly ContactSource[]};
type ReviewStructure=ContactSource&{customerId?:unknown;parentId?:unknown;parentStructureId?:unknown};
export type ContactReviewFlag="missing"|"malformed"|"linkedOnly"|"shared"|"identity";
export const contactReviewLabels:Record<ContactReviewFlag,string>={missing:"Sem número principal válido",malformed:"Formato a conferir",linkedOnly:"Contato/unidade com número",shared:"Número em outros cadastros",identity:"Identidade duplicada"};
type Candidate={number:string;source:string;name:string};
type Review={flags:ContactReviewFlag[];linked:Candidate[];shared:{number:string;others:number}[]};
const valueText=(v:unknown)=>typeof v==="string"?v.trim():"";
const formatted=(v:unknown)=>{const text=valueText(v);if(!/^\+?[\d\s().-]+$/.test(text)||text.startsWith("+")&&(!text.startsWith("+55")||![12,13].includes(text.replace(/\D/g,"").length))||!hasUsablePhone(text))return null;return normalizeWhatsAppPhone(text);};
const fieldPresent=(v:unknown)=>v!==undefined&&v!==null&&(typeof v!=="string"||Boolean(v.trim()));
const fieldValues=(row:ContactSource)=>[row.phone,row.whatsapp];
const active=(row:ContactSource)=>!/^inativ|^cancelad/i.test(valueText(row.status));
/**
 * Review format, not ownership or WhatsApp registration. Maps phones to unique
 * customer IDs, including explicitly linked units and named contacts, without
 * copying a child's number to the parent or suggesting a merge.
 */
export function customerContactAudit(customers:readonly ReviewCustomer[],structures:readonly ReviewStructure[]=[]){
 const ids=new Map<string,number>(),structureIds=new Map<string,number>(),owners=new Map<string,Set<string>>(),entries=new Map<string,Review>();
 for(const c of customers)if(c.id)ids.set(c.id,(ids.get(c.id)||0)+1);
 for(const s of structures){const id=valueText(s.id);if(id)structureIds.set(id,(structureIds.get(id)||0)+1);}
 const byStructure=new Map(structures.filter(s=>structureIds.get(valueText(s.id))===1).map(s=>[valueText(s.id),s]));
 const consistentLineage=(s:ReviewStructure,customerId:string)=>{
  const visited=new Set<string>();let entry:ReviewStructure|undefined=s;
  while(entry){
   const id=valueText(entry.id),parent=valueText(entry.parentId||entry.parentStructureId);
   if(!id||visited.has(id)||valueText(entry.customerId)!==customerId||!active(entry))return false;
   visited.add(id);if(!parent)return true;
   entry=byStructure.get(parent);if(!entry)return false;
  }
  return false;
 };
 const linkedStructures=new Map<string,ReviewStructure[]>();
 for(const s of structures){
  const id=valueText(s.id),customerId=valueText(s.customerId);
  if(!id||structureIds.get(id)!==1||ids.get(customerId)!==1||!consistentLineage(s,customerId))continue;
  linkedStructures.set(customerId,[...(linkedStructures.get(customerId)||[]),s]);
 }
 const allNumbers=new Map<string,Set<string>>();
 for(const c of customers){
  if(!c.id||ids.get(c.id)!==1){entries.set(c.id,{flags:["identity"],linked:[],shared:[]});continue;}
  const primary=new Set(fieldValues(c).map(formatted).filter((n):n is string=>Boolean(n))),linked:Candidate[]=[],all=new Set(primary);
  const contacts=Array.isArray(c.contacts)?c.contacts:[],contactIds=new Map<string,number>();
  for(const x of contacts){const id=valueText(x.id);if(id)contactIds.set(id,(contactIds.get(id)||0)+1);}
  for(const [source,rows] of [["Contato",contacts.filter(x=>valueText(x.id)&&contactIds.get(valueText(x.id))===1&&active(x))],["Unidade/setor",linkedStructures.get(c.id)||[]]] as const){
   for(const row of rows){
    for(const number of new Set(fieldValues(row).map(formatted).filter((n):n is string=>Boolean(n)))){
     all.add(number);
     if(!primary.has(number)&&!linked.some(x=>x.number===number&&x.source===source&&x.name===valueText(row.name)))linked.push({number,source,name:valueText(row.name)||"Sem nome"});
    }
   }
  }
  const flags:ContactReviewFlag[]=[];
  if(!primary.size)flags.push("missing");
  if(fieldValues(c).some(v=>fieldPresent(v)&&!formatted(v)))flags.push("malformed");
  if(!primary.size&&linked.length)flags.push("linkedOnly");
  entries.set(c.id,{flags,linked,shared:[]});allNumbers.set(c.id,all);
  for(const number of all){let set=owners.get(number);if(!set){set=new Set();owners.set(number,set);}set.add(c.id);}
 }
 for(const [id,numbers] of allNumbers){
  const entry=entries.get(id)!;
  for(const number of numbers){const others=(owners.get(number)?.size||0)-1;if(others>0)entry.shared.push({number,others});}
  if(entry.shared.length)entry.flags.push("shared");
 }
 const activeRows=customers.filter(c=>c.status==="Ativo"&&Boolean(entries.get(c.id)?.flags.length));
 return {entries,counts:{all:activeRows.length,...Object.fromEntries((Object.keys(contactReviewLabels) as ContactReviewFlag[]).map(flag=>[flag,activeRows.filter(c=>entries.get(c.id)?.flags.includes(flag)).length])) as Record<ContactReviewFlag,number>}};
}
