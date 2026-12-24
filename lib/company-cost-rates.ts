export const COST_RATE_MODULE="Referências de custo";
export type CostRate={id:string;name:string;category:"Hora técnica"|"Quilometragem";value:number;date:string;createdAt:string;status:"Ativo"};
type Row=Record<string,unknown>;
export function validCostRate(row:Row):row is Row&CostRate{
 const date=String(row.date||"");
 const tick=Date.parse(date+"T00:00:00Z");
 return typeof row.id==="string"&&/^RATE-[a-zA-Z0-9-]{1,80}$/.test(row.id)&&typeof row.name==="string"&&row.name.trim().length>0&&row.name.length<=100&&["Hora técnica","Quilometragem"].includes(String(row.category))&&typeof row.value==="number"&&Number.isFinite(row.value)&&row.value>0&&row.value<=1000000&&Math.abs(row.value*100-Math.round(row.value*100))<1e-6&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(tick)&&new Date(tick).toISOString().slice(0,10)===date&&row.status==="Ativo"&&typeof row.createdAt==="string"&&Number.isFinite(Date.parse(row.createdAt));
}
export function currentCostRates(rows:Row[],today:string):CostRate[]{
 const chosen=new Map<string,CostRate>();
 for(const row of rows.filter(validCostRate).filter(r=>r.date<=today).sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt.localeCompare(a.createdAt)||b.id.localeCompare(a.id))){
  const key=row.category+"|"+row.name.trim().toLocaleUpperCase("pt-BR");
  if(!chosen.has(key))chosen.set(key,row);
 }
 return [...chosen.values()].sort((a,b)=>a.category.localeCompare(b.category,"pt-BR")||a.name.localeCompare(b.name,"pt-BR"));
}
