import {receiptClasses,paymentClasses,type Mapping,type ReceiptClass,type PaymentClass} from "./automation-executive-dashboard.ts";
export type DreCategory={category:string|null;receiveCents:number;payCents:number};
type Entry={category:string;receive:Mapping["receive"];pay:Mapping["pay"]};
export type DreTemplate={version:1;entries:Entry[]};
const validCategory=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=300&&v.trim()===v;
const validReceive=(v:unknown):v is Mapping["receive"]=>v===""||receiptClasses.includes(v as ReceiptClass);
const validPay=(v:unknown):v is Mapping["pay"]=>v===""||paymentClasses.includes(v as PaymentClass);
export function readDreTemplate(raw:string):DreTemplate{
 if(typeof raw!=="string"||raw.length>100000)throw Error("Arquivo de classificação acima do limite.");
 let value:unknown;try{value=JSON.parse(raw);}catch{throw Error("Arquivo de classificação inválido.");}
 if(!value||typeof value!=="object"||!("version" in value)||value.version!==1||!("entries" in value)||!Array.isArray(value.entries)||value.entries.length>100||value.entries.length===0)throw Error("Modelo de classificação incompatível.");
 const seen=new Set<string>();
 const entries=value.entries.map((e:unknown)=>{
  if(!e||typeof e!=="object"||!("category" in e)||!("receive" in e)||!("pay" in e)||!validCategory(e.category)||!validReceive(e.receive)||!validPay(e.pay)||(!e.receive&&!e.pay)||seen.has(e.category))throw Error("Categoria duplicada ou classificação inválida.");
  seen.add(e.category);return {category:e.category,receive:e.receive,pay:e.pay};
 });
 return {version:1,entries};
}
export function buildDreTemplate(groups:readonly DreCategory[],mapping:readonly Mapping[]):DreTemplate{
 if(groups.length!==mapping.length||groups.length>100)throw Error("Classificação incompatível.");
 const entries=groups.flatMap((g,i)=>validCategory(g.category)?[{category:g.category,receive:g.receiveCents>0?mapping[i].receive:"",pay:g.payCents>0?mapping[i].pay:""}]:[]).filter(e=>e.receive||e.pay);
 return readDreTemplate(JSON.stringify({version:1,entries}));
}
export function applyDreTemplate(groups:readonly DreCategory[],template:DreTemplate){
 const checked=readDreTemplate(JSON.stringify(template)),byCategory=new Map(checked.entries.map(e=>[e.category,e]));
 let applied=0,remaining=0;const used=new Set<string>();
 const mapping=groups.map(g=>{
  const e=validCategory(g.category)?byCategory.get(g.category):undefined;
  if(e)used.add(e.category);
  const receive:Mapping["receive"]=g.receiveCents>0?(e?.receive??""):"",pay:Mapping["pay"]=g.payCents>0?(e?.pay??""):"";
  if(g.receiveCents>0){if(receive)applied++;else remaining++;}
  if(g.payCents>0){if(pay)applied++;else remaining++;}
  return {receive,pay};
 });
 return {mapping,applied,remaining,unused:checked.entries.length-used.size,requiresConfirmation:true as const,persisted:false as const};
}
