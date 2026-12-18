import { isOpenMobileOrder } from "./mobile-field.ts";
import type { ReportCompanyProfile } from "./report-company-profile.ts";
import { readOrderSignatures } from "./service-order-signatures.ts";
import {equipmentWorkRows,usesEquipmentWork,workPhotoKey} from "./order-equipment-checklist.ts";
import {equipmentLabelCategory} from "./order-equipment-label-evidence.ts";
type Item=Record<string,unknown>;
const text=(value:unknown,max:number)=>String(value??"").trim().slice(0,max);
const safeImage=(value:unknown):value is string=>typeof value==="string"&&(/^\/api\/os-media\/[a-f0-9]{64}\.(jpg|png|webp)$/.test(value)||(value.length<=350000&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value)));
/** Called only after the route authorizes the current order in the tenant state. */
export function fieldCustomerHistory(order:Item,orders:Item[]) {
  if(typeof order.customerId!=="string"||!order.customerId.trim())return [];
  return orders.filter(item=>item.id!==order.id&&item.customerId===order.customerId&&!isOpenMobileOrder(item.status)&&!/cancelad/i.test(String(item.status))).sort((a,b)=>String(b.checkOutAt||b.date||"").localeCompare(String(a.checkOutAt||a.date||""))).slice(0,10).map(item=>({id:text(item.id,100),date:text(item.checkOutAt||item.date,40),service:text(item.service,300),diagnosis:text(item.diagnosis,4000),report:text(item.executedService,8000),unit:text(item.unit,120)}));
}
export type ReceiptCompany=ReportCompanyProfile;
export function serviceOrderDocumentData(order:Item,company?:ReceiptCompany) {
  const photos=order.photos as Record<string,unknown>|undefined,signatures=readOrderSignatures(order);
  const stages=(["before","after"] as const).flatMap(stage=>{
    const all=[...(Array.isArray(photos?.[stage])?photos[stage] as unknown[]:[]),...(Array.isArray(photos?.[stage==="before"?"Antes":"Depois"])?photos[stage==="before"?"Antes":"Depois"] as unknown[]:[]),order[stage==="before"?"photoBefore":"photoAfter"]].filter(safeImage);
    return [...new Set(all)].slice(0,10).map((src,index)=>({id:`${stage}-${index}`,label:`${stage==="before"?"Antes":"Depois"} ${index+1}`,src}));
  });
  const related=new Set<string>();
  const equipmentWork=usesEquipmentWork(order)&&order.equipmentWork?equipmentWorkRows(order).map(asset=>{
    related.add(equipmentLabelCategory(asset.id));
    const rows=[{key:"label",label:"Etiqueta",src:asset.label.photo},...asset.steps.map(step=>{
      related.add(workPhotoKey(asset.id,step.key));
      return {key:step.key,label:step.label,src:step.photo};
    })];
    return {id:asset.id,title:asset.title,results:[`Etiqueta: ${asset.label.photo?"Foto registrada":asset.label.reason||"Pendente"}`,...asset.steps.map(step=>`${step.label}: ${step.waived?"Não se aplica — "+step.note:step.done?(step.note||"Foto registrada"):"Pendente"}`)], photos:rows.filter(row=>safeImage(row.src)).map(row=>({id:`equip-${asset.id}-${row.key}`,label:`${asset.title} · ${row.label}`,src:row.src}))};
  }):[];
  const extra=Object.entries(photos||{}).filter(([category])=>!related.has(category)&&!["before","after","Antes","Depois"].includes(category)).flatMap(([category,items])=>(Array.isArray(items)?items:[]).filter(safeImage).map((src,index)=>({id:`extra-${category}-${index}`,label:`${category} ${index+1}`,src})));
  const all=[...equipmentWork.flatMap(asset=>asset.photos),...stages,...extra].slice(0,30);
  return {id:text(order.id,100),client:text(order.client,150),unit:text(order.unit,120),address:text(order.address,250),contactPhone:text(order.whatsappPhone,40),service:text(order.request||order.customerRequest||order.service,300),status:text(order.status,70),completedAt:text(order.checkOutAt,40),scheduledDate:[text(order.date,32),text(order.time,16)].filter(Boolean).join(" • "),diagnosis:text(order.diagnosis,4000),report:text(order.executedService,8000),signer:signatures.client.name,technician:text(signatures.technician.name||order.tech,120),signatures,company,photos:all,equipmentWork:equipmentWork.map(({id,title,results,photos})=>({id,title,results,photoIds:photos.map(photo=>photo.id)}))};
}
export function fieldOrderReceipt(order:Item,company?:ReceiptCompany) {
  if(isOpenMobileOrder(order.status)||/cancelad/i.test(String(order.status))||!order.checkOutAt)return null;
  return serviceOrderDocumentData(order,company);
}
export type FieldOrderReceipt=NonNullable<ReturnType<typeof fieldOrderReceipt>>;
const escape=(value:string)=>value.replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]!));
export function receiptDocument(receipt:FieldOrderReceipt,selected:string[]) {
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Comprovante ${escape(receipt.id)}</title><style>body{font:16px Arial;color:#102944;max-width:800px;margin:32px auto;padding:20px}h1{border-bottom:4px solid #1674bd;padding-bottom:18px}p{white-space:pre-wrap;overflow-wrap:anywhere}img{max-width:100%;max-height:500px}figure{break-inside:avoid}small{color:#455b70}@media print{body{margin:0}}</style><h1>ProAR · Comprovante de atendimento</h1><h2>${escape(receipt.id)} · ${escape(receipt.client)}</h2><p>${escape(receipt.unit)}\n${escape(receipt.service)}</p><small>Conclusão confirmada no servidor: ${escape(receipt.completedAt)}</small><h3>Diagnóstico</h3><p>${escape(receipt.diagnosis)}</p><h3>Serviço executado</h3><p>${escape(receipt.report)}</p><p>Aceite: ${escape(receipt.signer||"Consultar registro da OS")}</p><h3>Assinaturas do atendimento</h3><div style="display:flex;gap:20px;flex-wrap:wrap"><figure style="flex:1;min-width:230px;border:1px solid #cbd5e1;padding:12px">${receipt.signatures.client.image?`<img alt="Assinatura do cliente" style="width:100%;height:90px;object-fit:contain" src="${receipt.signatures.client.image}">`:"<p>Assinatura do cliente não registrada.</p>"}<figcaption>Cliente: ${escape(receipt.signer)}</figcaption></figure><figure style="flex:1;min-width:230px;border:1px solid #cbd5e1;padding:12px">${receipt.signatures.technician.image?`<img alt="Assinatura do técnico" style="width:100%;height:90px;object-fit:contain" src="${receipt.signatures.technician.image}">`:"<p>Assinatura do técnico não registrada.</p>"}<figcaption>Técnico: ${escape(receipt.technician)}${receipt.signatures.technician.source==="employee-default"?" · assinatura padrão cadastrada":""}</figcaption></figure></div>${receipt.photos.filter(photo=>selected.includes(photo.id)&&safeImage(photo.src)).map(photo=>`<figure><figcaption>${escape(photo.label)}</figcaption><img alt="${escape(photo.label)}" src="${photo.src}"></figure>`).join("")}<small>Documento de atendimento · não substitui documento fiscal.</small></html>`;
}
