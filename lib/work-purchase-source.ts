import {compatibleMaterialUnit,type MaterialKey,type WorkMaterialCoverageEntry} from "./work-material-estimate.ts";
type Row=Record<string,unknown>;
const str=(value:unknown)=>typeof value==="string"?value:"";
const rows=(value:unknown):Row[]=>Array.isArray(value)?value.filter((r):r is Row=>!!r&&typeof r==="object"&&!Array.isArray(r)):[];
const qty=(value:unknown):value is number=>typeof value==="number"&&Number.isFinite(value)&&value>=0&&value<=1e8;
const positive=(value:unknown):value is number=>qty(value)&&value>0;
const norm=(value:unknown)=>str(value).normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
export function workSourceProducts(products:Row[],key:MaterialKey){
 return products.filter(p=>str(p.id)&&products.filter(x=>x.id===p.id).length===1&&norm(p.kind)!=="servico"&&!/inativ|cancelad|excluid/.test(norm(p.status))&&compatibleMaterialUnit(p.unitOfMeasure,key));
}
export function workSourcePurchaseItems(purchases:Row[],productId:string){
 if(!productId)return [];
 return purchases.flatMap(purchase=>{
  if(!str(purchase.id)||purchases.filter(p=>p.id===purchase.id).length!==1)return [];
  const items=rows(purchase.purchaseItems);
  return items.filter(item=>str(item.id)&&items.filter(i=>i.id===item.id).length===1&&item.productId===productId&&!["servico","custo adicional"].includes(norm(item.kind))&&positive(item.quantity)).map(item=>({purchase,item}));
 });
}
/** Read-only evidence; neither global stock nor an order remaining balance is allocated to a work. */
export function inspectWorkPurchaseSource(products:Row[],purchases:Row[],key:MaterialKey,entry:WorkMaterialCoverageEntry){
 const product=workSourceProducts(products,key).find(p=>p.id===entry.catalogProductId);
 if(!product)return {ok:false,error:"Produto não localizado com unidade compatível."} as const;
 const stock=qty(product.stockCurrent)?product.stockCurrent:null;
 if(!entry.purchaseId&&!entry.purchaseItemId)return {ok:true,product,stock,order:null} as const;
 const selected=workSourcePurchaseItems(purchases,str(product.id)).find(x=>x.purchase.id===entry.purchaseId&&x.item.id===entry.purchaseItemId);
 if(!selected)return {ok:false,error:"Compra ou item vinculado não localizado, ambíguo ou incompatível."} as const;
 const {purchase,item}=selected,ordered=Number(item.quantity);
 const unitVerified=compatibleMaterialUnit(item.unitOfMeasure,key);
 const status=norm(purchase.status),approved=purchase.approvalRequired!==true||norm(purchase.approvalStatus)==="aprovado";
 const receiptRows=rows(purchase.receiptHistory);
 let invalid=purchase.receiptHistory!==undefined&&(!Array.isArray(purchase.receiptHistory)||receiptRows.length!==purchase.receiptHistory.length);
 let received=0;
 const receiptIds=new Set<string>();
 for(const receipt of receiptRows){
  const receiptId=str(receipt.id),lines=rows(receipt.items);
  if(!receiptId||receiptIds.has(receiptId)||!Array.isArray(receipt.items)||lines.length!==receipt.items.length){invalid=true;break;}
  receiptIds.add(receiptId);
  const matches=lines.filter(x=>x.itemId===item.id);
  if(matches.length>1||matches.some(x=>x.productId!==product.id||!positive(x.quantity))){invalid=true;break;}
  if(matches.length)received+=Number(matches[0].quantity);
 }
 if(received>ordered+1e-8||status==="recebida"&&Math.abs(received-ordered)>1e-8||status==="recebida parcialmente"&&!receiptRows.length)invalid=true;
 const open=["enviada ao fornecedor","aguardando entrega","recebida parcialmente"].includes(status)&&approved;
 const documented=invalid||!unitVerified?null:received;
 const remaining=open&&documented!==null?Math.max(0,Math.round((ordered-documented)*1000)/1000):null;
 return {ok:true,product,stock,order:{purchase,item,ordered,received:documented,remaining,unitVerified,invalid,open}} as const;
}
