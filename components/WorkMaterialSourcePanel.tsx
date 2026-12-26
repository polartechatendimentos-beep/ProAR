"use client";
import {useMemo} from "react";
import {workSourceProducts,workSourcePurchaseItems,inspectWorkPurchaseSource} from "@/lib/work-purchase-source";
import type {MaterialKey,WorkMaterialCoverageEntry} from "@/lib/work-material-estimate";
type Row=Record<string,unknown>;
const fmt=(value:number|null)=>value===null?"A conferir":value.toLocaleString("pt-BR",{maximumFractionDigits:3});
export function WorkMaterialSourcePanel({material,entry,products,purchases,status,onChange}:{material:MaterialKey;entry:WorkMaterialCoverageEntry;products:Row[];purchases:Row[];status:"synced"|"offline"|"pending";onChange:(patch:Partial<WorkMaterialCoverageEntry>)=>void}){
 const eligible=useMemo(()=>workSourceProducts(products,material),[products,material]);
 const lines=useMemo(()=>workSourcePurchaseItems(purchases,entry.catalogProductId??""),[purchases,entry.catalogProductId]);
 const selectedLine=lines.findIndex(x=>x.purchase.id===entry.purchaseId&&x.item.id===entry.purchaseItemId);
 const result=entry.catalogProductId?inspectWorkPurchaseSource(products,purchases,material,entry):null;
 return <details className="material-reference material-source">
  <summary>Conferir produto e compra do sistema</summary>
  <p>Consulta por identificador. O vínculo de referência não reserva material para esta obra nem altera as quantidades da previsão.</p>
  {status!=="synced"?<small role="status">{status==="offline"?"Base local, possivelmente desatualizada.":"Aguardando sincronização do ERP."} Conecte e atualize antes de conferir.</small>:<>
   <div className="material-fields">
    <label>Produto cadastrado<select value={entry.catalogProductId??""} onChange={e=>onChange({catalogProductId:e.target.value,purchaseId:"",purchaseItemId:""})}><option value="">Não vinculado</option>{entry.catalogProductId&&!eligible.some(p=>p.id===entry.catalogProductId)&&<option value={entry.catalogProductId} disabled>Vínculo pendente de revisão</option>}{eligible.map(p=><option key={String(p.id)} value={String(p.id)}>{String(p.name??p.id)} · {String(p.unitOfMeasure)}</option>)}</select></label>
    <label>Compra / item<select disabled={!entry.catalogProductId} value={selectedLine<0?(entry.purchaseId?"unresolved":""):String(selectedLine)} onChange={e=>{const line=e.target.value===""?undefined:lines[Number(e.target.value)];onChange({purchaseId:line?String(line.purchase.id):"",purchaseItemId:line?String(line.item.id):""});}}><option value="">Sem referência de compra</option>{selectedLine<0&&entry.purchaseId&&<option value="unresolved" disabled>Vínculo pendente de revisão</option>}{lines.map((line,i)=><option key={JSON.stringify([line.purchase.id,line.item.id])} value={String(i)}>{String(line.purchase.id)} · {String(line.purchase.name??"Compra")} · {String(line.purchase.status??"Sem status")} · item {String(line.item.id)}</option>)}</select></label>
   </div>
   {result?.ok?<div className="material-source-evidence"><small>Saldo global do cadastro: <b>{fmt(result.stock)}</b> {String(result.product.unitOfMeasure)} (não é saldo reservado da obra).</small>{result.order&&<><small>Compra {String(result.order.purchase.id)} · {String(result.order.purchase.status??"Sem status")} · item {String(result.order.item.id)}</small><small>Quantidade no documento: <b>{fmt(result.order.ordered)}</b> {String(result.order.item.unitOfMeasure??"unidade não informada")}</small><small>Recebimento registrado: <b>{fmt(result.order.received)}</b> · saldo em pedido: <b>{fmt(result.order.remaining)}</b></small>{!result.order.unitVerified&&<small role="alert">Unidade do item não confirmada; não compare o recebimento com as quantidades da obra.</small>}{result.order.invalid&&<small role="alert">Histórico de recebimento inconsistente. Confira a compra.</small>}{!result.order.open&&<small>Não há confirmação de pedido aberto aprovado para usar como cobertura.</small>}</>}</div>:result?<small role="alert">{result.error}</small>:<small>Escolha um produto com a mesma unidade do insumo.</small>}
  </>}
 </details>;
}
