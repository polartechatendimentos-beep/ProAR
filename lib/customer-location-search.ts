import { normalizeBrazilDocument } from "./document-validation.ts";
import {customerHierarchy,hierarchySelection,type HierarchyCustomer,type HierarchyRecord,type HierarchySelection} from "./customer-hierarchy.ts";

export type LocationSearchCustomer=HierarchyCustomer&{legalName?:string;tradeName?:string;doc?:string;phone?:string;whatsapp?:string;contact?:string;address?:string;status?:string};
export type LocationSearchOption<C extends LocationSearchCustomer=LocationSearchCustomer>={
 id:string;name:string;path:string;address:string;icon:"location"|"customer";customer:C;selection:HierarchySelection;match:"phone"|"document"|"alias"|"text";score:number;
};
const normalize=(value:unknown)=>String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^\p{L}\p{N}]+/gu," ").trim().toLocaleLowerCase("pt-BR");
const digits=(value:unknown)=>String(value??"").replace(/\D/g,"");
const phoneDigits=(value:unknown)=>digits(value).replace(/^55(?=\d{10,11}$)/,"");
const isActive=(value:unknown)=>!/inativ|cancelad|exclu[ií]d/i.test(String(value??""));
/** Exact number/document search lists principal clients only; never treats a unit as the payer. */
export function searchCustomerLocations<C extends LocationSearchCustomer>(customers:C[],structures:HierarchyRecord[],query:string,limit=10):LocationSearchOption<C>[]{
 const term=normalize(query),numeric=Boolean(query.trim()&&/^[+\d\s()./-]+$/.test(query)&&digits(query)),number=digits(query),phone=phoneDigits(query);
 const result:LocationSearchOption<C>[]=[];
 const documentQuery=normalizeBrazilDocument(query);
 const alphaDocument=/^[A-Z0-9]{12}\d{2}$/.test(documentQuery)&&/[A-Z]/.test(documentQuery);
 for(const customer of customers){
  if(!customer.id||!customer.name||!isActive(customer.status))continue;
  const nodes=customerHierarchy(customer,structures,customers);
  const push=(name:string,id:string,icon:"location"|"customer",selection:HierarchySelection,score:number,match:LocationSearchOption["match"])=>{
   if(score<=0)return;
   result.push({id,name,icon,customer,selection,address:selection.address||"",path:selection.path.join(" • "),score,match});
  };
  const identity=hierarchySelection(customer,nodes);
  if(alphaDocument){if(normalizeBrazilDocument(customer.doc)===documentQuery)push(customer.name,"customer:"+customer.id,"customer",identity,160,"document");continue;}
  if(numeric){
   const numbers=[customer.phone,customer.whatsapp].map(phoneDigits).filter(Boolean);
   const doc=normalizeBrazilDocument(customer.doc);
   const exactPhone=phone.length>=10&&phone.length<=11&&numbers.includes(phone);
   const exactDoc=(number.length===11||number.length===14)&&doc===number;
   if(exactPhone||exactDoc)push(customer.name,"customer:"+customer.id,"customer",identity,160,exactPhone?"phone":"document");
   else if(number.length>=4&&number.length<10&&(numbers.some(n=>n.includes(number))||doc.includes(number)))push(customer.name,"customer:"+customer.id,"customer",identity,60,numbers.some(n=>n.includes(number))?"phone":"document");
   continue;
  }
  const names=[customer.name,customer.legalName,customer.tradeName].map(normalize).filter(Boolean);
  const cName=normalize(customer.name),alias=names.slice(1);
  const cScore=!term?2:cName===term?140:alias.includes(term)?135:cName.startsWith(term)?110:alias.some(n=>n.startsWith(term))?105:names.some(n=>n.includes(term))?92:normalize(customer.contact).includes(term)?70:normalize(customer.address).includes(term)?65:0;
  push(customer.name,"customer:"+customer.id,"customer",identity,cScore,alias.includes(term)?"alias":"text");
  const parents=new Set(nodes.map(node=>node.parentId).filter(Boolean));
  for(const node of nodes){
   if(node.issue||!isActive(node.record.status)||!(node.kind==="unit"||node.kind==="sector"||node.kind==="room"||(!parents.has(node.id)&&node.kind==="other")))continue;
   const selection=hierarchySelection(customer,nodes,node.id),name=normalize(node.name),path=normalize(selection.path.join(" ")),address=normalize(node.record.address);
   const score=!term?1:name===term?145:name.startsWith(term)?108:name.includes(term)?95:path.includes(term)?80:term.split(" ").every(token=>path.includes(token))?70:address.includes(term)?65:0;
   push(node.name,node.id,"location",selection,score,"text");
  }
 }
 return result.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name,"pt-BR")||a.id.localeCompare(b.id)).slice(0,Math.max(1,Math.min(50,limit)));
}
