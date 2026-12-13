export type PostSaleHistory={id:string;date:string;service:string;status:string};
export type PostSaleItem={key:string;phone:string;customerId?:string|null;customerName?:string;history?:readonly PostSaleHistory[];postSaleReviewAllowed?:boolean};
const normalized=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
export function postSaleCandidates(items:readonly PostSaleItem[]){
 const found=new Map<string,{phone:string;customerId:string;customerName:string;order:PostSaleHistory}>();
 const ambiguous=new Set<string>();
 for(const item of items){
  if(!item.postSaleReviewAllowed||!item.customerId||!item.phone)continue;
  for(const order of item.history??[]){
   if(!order.id||!(/^(?:os )?(?:concluida|finalizada)$/.test(normalized(order.status))))continue;
   const previous=found.get(order.id);
   if(previous&&(previous.phone!==item.phone||previous.customerId!==item.customerId)){ambiguous.add(order.id);continue;}
   if(!previous)found.set(order.id,{phone:item.phone,customerId:item.customerId,customerName:item.customerName||"Cliente",order});
  }
 }
 return [...found.values()].filter(item=>!ambiguous.has(item.order.id)).sort((a,b)=>b.order.date.localeCompare(a.order.date)||a.order.id.localeCompare(b.order.id));
}
