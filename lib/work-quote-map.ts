import {legacyMaterialReplaced} from "./work-stage-composition.ts";
import {estimateWorkMaterials,estimateWorkPurchases,MATERIAL_KEYS,MATERIAL_LABELS,type MaterialKey,type WorkMaterialPlanning} from "./work-material-estimate.ts";
import {workSourceProducts,inspectWorkPurchaseSource} from "./work-purchase-source.ts";
type Row=Record<string,unknown>;
type QuoteLine={key:MaterialKey;label:string;quantity:number;unit:string;productId:string;productName:string;references:string[];issues:string[]};
const obj=(value:unknown):Row=>value&&typeof value==="object"&&!Array.isArray(value)?value as Row:{};
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
const qty=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>0&&v<=1e8;
const round=(n:number)=>Number(n.toFixed(9));
/** A worksheet for internal quotation preparation, not a purchase, reservation or supplier quote. */
export function buildWorkQuoteMap(plan:WorkMaterialPlanning|undefined,totalHouses:number,records:unknown,products:Row[],purchases:Row[]){
 const errors:string[]=[],lines:QuoteLine[]=[];
 if(!Array.isArray(records))return {lines,errors:["Histórico de requisições inválido."],approved:0,pending:0,ready:false};
 const rows=records.map(obj);
 const ids=rows.map(r=>str(r.id));
 if(ids.some(id=>!id)||new Set(ids).size!==ids.length||rows.some(r=>!["Pendente","Aprovada para cotação","Rejeitada","Cancelada"].includes(str(r.status))||!Array.isArray(r.items)||!r.items.length||r.items.some(raw=>{const item=obj(raw);return !MATERIAL_KEYS.includes(item.material as MaterialKey)||!qty(item.quantity)||!str(item.unit);})||new Set(r.items.map(raw=>obj(raw).material)).size!==r.items.length)){
  return {lines,errors:["Histórico inconsistente. Confira as requisições antes de preparar a cotação."],approved:0,pending:0,ready:false};
 }
 const approved=rows.filter(r=>r.status==="Aprovada para cotação"),pending=rows.filter(r=>r.status==="Pendente");
 if(!approved.length)return {lines,errors,approved:0,pending:pending.length,ready:false};
 const estimate=plan?estimateWorkMaterials(plan,totalHouses):null;
 if(!plan||!estimate?.complete)return {lines,errors:["Confirme o planejamento atualizado para preparar a cotação."],approved:approved.length,pending:pending.length,ready:false};
 const forecast=estimateWorkPurchases(plan,estimate);
 for(const key of MATERIAL_KEYS){
  const selected=approved.flatMap(r=>(r.items as unknown[]).map(obj).filter(i=>i.material===key).map(i=>({r,i})));
  if(!selected.length)continue;
  const row=forecast.rows.find(r=>r.key===key)!;
  const quantity=round(selected.reduce((sum,{i})=>sum+Number(i.quantity),0));
  const committed=round([...approved,...pending].flatMap(r=>(r.items as unknown[]).map(obj).filter(i=>i.material===key)).reduce((sum,i)=>sum+Number(i.quantity),0));
  const issues:string[]=[];
  const coverage=plan.materialCoverage?.[key];
  const productId=str(coverage?.catalogProductId);
  const product=workSourceProducts(products,key).find(p=>p.id===productId);
  if(legacyMaterialReplaced(plan.stageCompositions,key))issues.push("A etapa já possui ficha personalizada; revise a requisição padrão.");
  if(row.supplied||committed>row.buy+1e-8)issues.push("Previsão mudou ou cobertura já registrada; revise as requisições.");
  if(!productId||!product)issues.push("Vincule um produto único e ativo, com unidade compatível.");
  if(selected.some(({i})=>str(i.catalogProductId)!==productId||i.unit!==row.unit))issues.push("Código do produto ou unidade mudou desde a aprovação.");
  if(row.unit==="un."&&!Number.isInteger(quantity))issues.push("Quantidade unitária fracionada.");
  if(coverage&&(coverage.purchaseId||coverage.purchaseItemId)){
   const source=inspectWorkPurchaseSource(products,purchases,key,coverage);
   if(!source.ok||!source.order||source.order.invalid||!source.order.unitVerified)issues.push("Compra vinculada precisa de conferência.");
   else if(source.order.open&&(source.order.remaining===null||source.order.remaining>row.incoming+1e-8))issues.push("Saldo da compra vinculada não está reconciliado com a previsão de chegada.");
  }
  lines.push({key,label:MATERIAL_LABELS[key],quantity,unit:row.unit,productId,productName:str(product?.name)||str(product?.description)||MATERIAL_LABELS[key],references:selected.map(({r})=>str(r.id)),issues});
 }
 for(const line of lines)if(line.productId&&lines.some(other=>other.key!==line.key&&other.productId===line.productId))line.issues.push("Mesmo produto vinculado a materiais distintos; confira a composição.");
 return {lines,errors,approved:approved.length,pending:pending.length,ready:lines.length>0&&lines.every(l=>!l.issues.length)};
}
/** CSV for internal use only; text cells are escaped and spreadsheet formula injection neutralized. */
export function workQuoteCsv(workName:string,map:ReturnType<typeof buildWorkQuoteMap>){
 if(!map.ready)return null;
 const cell=(value:string)=>'"'+(/^[\s\uFEFF]*[=+@\-\t\r\n]/.test(value)?"'"+value:value).replace(/"/g,'""')+'"';
 const header=["Obra","Material","Código interno","Produto","Quantidade","Unidade","Requisições","Finalidade"];
 return "\uFEFF"+[header,...map.lines.map(l=>[workName,l.label,l.productId,l.productName,String(l.quantity).replace(".",","),l.unit,l.references.join(" | "),"Preparação de cotação interna; não é pedido de compra"])].map(row=>row.map(cell).join(";")).join("\r\n");
}
