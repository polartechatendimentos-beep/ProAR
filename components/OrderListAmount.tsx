import {orderListValue} from "@/lib/order-list-value";
export function OrderListAmount({order}:{order:Parameters<typeof orderListValue>[0]}){
 const value=orderListValue(order);
 return <span className="os-list-amount" data-value-kind={value.kind}><strong>{value.amount===null?"—":value.amount.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</strong><small>{value.label}</small></span>;
}
