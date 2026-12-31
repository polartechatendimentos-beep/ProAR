type ContextCustomer={id?:string;phone?:string;whatsapp?:string;address?:string};
// Compare complete Brazilian numbers only; no suffix matching, and never choose a duplicate.
function brazilianPhone(value:string):string{
  let digits=value.replace(/\D/g,"");
  if((digits.length===12||digits.length===13)&&digits.startsWith("55"))digits=digits.slice(2);
  return digits.length===10||digits.length===11?digits:"";
}
export function exactContextCustomer<T extends ContextCustomer>(phone:string,customers:readonly T[]):T|undefined {
  const key=brazilianPhone(phone);
  if(!key||customers.length>=30)return undefined; // Consulta paginada: exclusividade não comprovada quando o limite foi atingido.
  const matches=customers.filter(row=>row.id&&(brazilianPhone(row.phone||"")===key||brazilianPhone(row.whatsapp||"")===key));
  const ids=new Set(matches.map(row=>row.id));
  return ids.size===1?matches[0]:undefined;
}
