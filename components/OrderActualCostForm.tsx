"use client";
import {useState,useRef} from "react";
import {ORDER_COST_KEYS,validOrderCostEntry,type OrderCostEntry,type OrderCostAmounts,type OrderCostKey} from "@/lib/order-cost-entries";
import type {orderCostEvidence} from "@/lib/order-cost-evidence";
const labels:Record<OrderCostKey,string>={materialCost:"Material completo (R$)",laborCost:"Mão de obra (R$)",travelCost:"Deslocamento (R$)",otherCosts:"Outros custos e tributos registrados (R$)",commission:"Comissão (R$)"};
type Evidence=ReturnType<typeof orderCostEvidence>;
export function OrderActualCostForm({orderId,evidence,onSave}:{orderId:string;evidence:Evidence;onSave:(entry:OrderCostEntry)=>Promise<boolean>}){
 const previous=evidence.entry;
 const [mode,setMode]=useState<"stock"|"manual">(previous?.materialMode??(evidence.materialLedgerComplete?"stock":evidence.materials!==null?"manual":"stock"));
 const [values,setValues]=useState<Record<OrderCostKey,string>>(()=>Object.fromEntries(ORDER_COST_KEYS.map(key=>{const current=previous?.amounts[key]??(previous?null:key==="materialCost"?evidence.materialLedgerComplete?null:evidence.materials:key==="laborCost"?evidence.labor:key==="travelCost"?evidence.travel:key==="otherCosts"?evidence.other:evidence.commission);return [key,current===null?"":String(current)];})) as Record<OrderCostKey,string>);
 const [reason,setReason]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState(false),[attempted,setAttempted]=useState(false);
 const attempt=useRef<OrderCostEntry|null>(null);
 async function save(){
  if(busy)return;
  let entry=attempt.current;
  if(!entry){const amounts=Object.fromEntries(ORDER_COST_KEYS.map(key=>[key,key==="materialCost"&&mode==="stock"?null:values[key].trim()===""?null:Number(values[key])])) as OrderCostAmounts;
   entry={id:"OCOST-"+crypto.randomUUID(),serviceOrderId:orderId,supersedesId:previous?.id??null,materialMode:mode,amounts,reason:reason.trim(),createdAt:new Date().toISOString(),status:"Ativo"};
   if(!validOrderCostEntry(entry)||!ORDER_COST_KEYS.some(key=>entry!.amounts[key]!==null)&&!evidence.materialLedgerComplete){setMessage("Informe valores válidos e uma justificativa de pelo menos cinco caracteres. Zero significa custo inexistente.");setError(true);return;}
   if(mode==="manual"&&evidence.materialLedgerComplete&&Math.abs((amounts.materialCost??0)-(evidence.materials??0))>0.01){setError(true);setMessage("O valor manual diverge das baixas valorizadas. Corrija a origem ou use o livro de estoque.");return;}
   attempt.current=entry;setAttempted(true);
  }
  setBusy(true);setMessage("");try{const ok=await onSave(entry);setError(!ok);setMessage(ok?"Custos registrados com sucesso.":"Salvamento não confirmado. Repita a mesma operação ou recarregue antes de editar.");}catch{setError(true);setMessage("Salvamento não confirmado. Repita a mesma operação ou recarregue antes de editar.");}finally{setBusy(false);}
 }
 return <details className="catalog-pricing-tool"><summary><strong>{previous?"Nova revisão dos custos realizados":"Registrar custos realizados"}</strong></summary><p>Os apontamentos são gerenciais, com histórico, e não movimentam estoque, pagamento ou nota fiscal. Zero confirma ausência de custo; deixe vazio se desconhecido.</p><fieldset disabled={busy||attempted} style={{border:0,padding:0,minWidth:0}}><label>Origem dos materiais<select value={mode} onChange={e=>setMode(e.target.value as typeof mode)}><option value="stock">Livro de estoque (quando completo)</option><option value="manual">Total real completo conferido manualmente</option></select></label>{mode==="manual"&&<small>Informe o total de material incluindo eventuais baixas, nunca apenas o complemento. O sistema não soma as duas origens.</small>}<div className="catalog-simulator-fields">{ORDER_COST_KEYS.filter(key=>key!=="materialCost"||mode==="manual").map(key=><label key={key}>{labels[key]}<input type="number" min="0" step=".01" value={values[key]} onChange={e=>setValues(old=>({...old,[key]:e.target.value}))}/></label>)}</div><label>Justificativa / comprovante de referência<textarea maxLength={500} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Ex.: conferido com apontamentos da equipe e comprovantes"/></label></fieldset><button type="button" className="primary-btn" disabled={busy} onClick={()=>void save()}>{busy?"Salvando…":attempted?"Confirmar novamente":"Salvar revisão"}</button>{message&&<p role={error?"alert":"status"}>{message}</p>}</details>;
}
