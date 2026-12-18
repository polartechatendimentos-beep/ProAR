type Row=Record<string,unknown>;
const record=(v:unknown):v is Row=>!!v&&typeof v==="object"&&!Array.isArray(v);
const id=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=200&&v===v.trim();
const present=(v:unknown)=>v!==undefined&&v!==null&&v!=="";
export const integritySources=["orders","finance","products","stockBook","financialLedger"] as const;
type Source=typeof integritySources[number];
type Summary={total:number;invalidRows:number;invalidIds:number;duplicateIds:number};
export function auditOperationalReferences(input:Record<Source,unknown>){
 const rows={} as Record<Source,Row[]>,indices={} as Record<Source,Map<string,number>>,sources={} as Record<Source,Summary>;
 for(const name of integritySources){
  const raw=input[name];
  if(!Array.isArray(raw)||raw.length>10000)throw Error("Fonte de auditoria indisponível ou acima do limite.");
  const valid=raw.filter(record),counts=new Map<string,number>();
  for(const row of valid)if(id(row.id))counts.set(row.id,(counts.get(row.id)??0)+1);
  rows[name]=valid;indices[name]=counts;
  sources[name]={total:raw.length,invalidRows:raw.length-valid.length,invalidIds:valid.filter(r=>!id(r.id)).length,duplicateIds:[...counts.values()].filter(n=>n>1).length};
 }
 function links(from:Source,field:string,to:Source){
  let absent=0,invalid=0,missing=0,ambiguous=0,matched=0;
  for(const row of rows[from]){
   const value=row[field];
   if(!present(value)){absent++;continue;}
   if(!id(value)){invalid++;continue;}
   const n=indices[to].get(value)??0;
   if(n===0)missing++;else if(n>1)ambiguous++;else matched++;
  }
  return {absent,invalid,missing,ambiguous,matched};
 }
 return {sources,links:{financeOrder:links("finance","serviceOrderId","orders"),stockProduct:links("stockBook","productId","products"),ledgerTitle:links("financialLedger","titleId","finance")},readOnly:true as const};
}
