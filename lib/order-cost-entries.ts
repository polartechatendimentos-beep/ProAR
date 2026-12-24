export const ORDER_COST_MODULE="Apontamentos de custo OS";
export const ORDER_COST_KEYS=["materialCost","laborCost","travelCost","otherCosts","commission"] as const;
export type OrderCostKey=typeof ORDER_COST_KEYS[number];
export type OrderCostAmounts=Record<OrderCostKey,number|null>;
export type OrderCostEntry={id:string;serviceOrderId:string;supersedesId:string|null;materialMode:"stock"|"manual";amounts:OrderCostAmounts;reason:string;createdAt:string;status:"Ativo"};
type Row=Record<string,unknown>;
const amount=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=100000000&&Math.abs(v*100-Math.round(v*100))<1e-6;
export function validOrderCostEntry(row:Row):row is Row&OrderCostEntry{
 const values=row.amounts as Row|undefined;
 return typeof row.id==="string"&&/^OCOST-[a-zA-Z0-9-]{1,80}$/.test(row.id)&&typeof row.serviceOrderId==="string"&&row.serviceOrderId.trim().length>0&&row.serviceOrderId.length<=150
 &&(row.supersedesId===null||(typeof row.supersedesId==="string"&&row.supersedesId!==row.id&&/^OCOST-[a-zA-Z0-9-]{1,80}$/.test(row.supersedesId)))
 &&(row.materialMode==="stock"||row.materialMode==="manual")&&Boolean(values&&!Array.isArray(values)&&typeof values==="object"&&Object.keys(values).length===ORDER_COST_KEYS.length&&ORDER_COST_KEYS.every(k=>values[k]===null||amount(values[k]))&&(row.materialMode!=="stock"||values.materialCost===null)&&(row.materialMode!=="manual"||values.materialCost!==null))
 &&typeof row.reason==="string"&&row.reason.trim().length>=5&&row.reason.length<=500&&row.status==="Ativo"&&typeof row.createdAt==="string"&&Number.isFinite(Date.parse(row.createdAt));
}
export function orderCostEntryHistory(entries:Row[],orderId:string){
 const all=entries.filter(r=>r.serviceOrderId===orderId);
 if(!all.length)return {latest:null as OrderCostEntry|null,entries:[] as OrderCostEntry[],conflict:false};
 if(!all.every(validOrderCostEntry))return {latest:null,entries:[],conflict:true};
 const valid=all as (Row&OrderCostEntry)[],ids=new Set(valid.map(r=>r.id)),roots=valid.filter(r=>r.supersedesId===null);
 if(ids.size!==valid.length||roots.length!==1||valid.some(r=>r.supersedesId!==null&&!ids.has(r.supersedesId)))return {latest:null,entries:[],conflict:true};
 const chain:OrderCostEntry[]=[roots[0]];
 while(chain.length<=valid.length){const next=valid.filter(r=>r.supersedesId===chain.at(-1)?.id);if(!next.length)break;if(next.length!==1||chain.some(r=>r.id===next[0].id))return {latest:null,entries:[],conflict:true};chain.push(next[0]);}
 if(chain.length!==valid.length)return {latest:null,entries:[],conflict:true};
 return {latest:chain.at(-1)??null,entries:chain,conflict:false};
}
export function verifyNewOrderCostEntry(entry:Row,previous:Row[],orders:Row[]){
 if(!validOrderCostEntry(entry))throw Error("Apontamento de custo inválido.");
 const order=orders.filter(row=>row.id===entry.serviceOrderId);
 if(order.length!==1||!/conclu[ií]d/i.test(String(order[0].status||"")))throw Error("Selecione uma OS concluída desta empresa.");
 const history=orderCostEntryHistory(previous,entry.serviceOrderId);
 if(history.conflict||entry.supersedesId!==(history.latest?.id??null))throw Error("Apontamento atualizado por outra operação. Recarregue e confira a última versão.");
}
