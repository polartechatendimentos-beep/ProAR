type Item={phone:string;customerId?:string|null;customerName?:string;postSaleReviewAllowed?:boolean;history?:readonly {id:string;status:string;date:string}[]};
export function loyaltyReview(items:readonly Item[]){
 const groups=new Map<string,Item[]>();
 for(const item of items){if(!item.customerId)continue;const group=groups.get(item.customerId)||[];group.push(item);groups.set(item.customerId,group);}
 return [...groups.entries()].flatMap(([customerId,group])=>{
  const first=group[0];
  if(group.some(item=>!item.postSaleReviewAllowed||!item.phone||item.phone!==first.phone))return [];
  const orders=new Map<string,string>();
  for(const item of group)for(const order of item.history||[]){
   if(order.id&&/^(?:os )?(?:concluida|finalizada)$/.test(order.status.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase()))orders.set(order.id,order.date);
  }
  if(orders.size<2)return [];
  return [{customerId,phone:first.phone,customerName:first.customerName||"Cliente",completed:orders.size}];
 }).sort((a,b)=>b.completed-a.completed||a.customerId.localeCompare(b.customerId));
}
