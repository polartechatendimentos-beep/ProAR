"use client";
import {useState,useRef} from "react";
import {ClipboardCheck,RefreshCw} from "lucide-react";
import type {CountEvidence,WorkCount} from "@/lib/work-inventory-count";
type View={revision:number;workRevision:number;operationalRevision:number;records:WorkCount[];options:CountEvidence[];canReview:boolean;locationId:string};
const fmt=(n:number|null)=>n===null?"Não comprovado":n.toLocaleString("pt-BR",{maximumFractionDigits:3});
export function WorkInventoryPanel({companyId,workId,canCount}:{companyId:string;workId:string;canCount:boolean}){
 const [view,setView]=useState<View|null>(null),[material,setMaterial]=useState(""),[counted,setCounted]=useState(""),[note,setNote]=useState(""),[reason,setReason]=useState<Record<string,string>>({}),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const countId=useRef("");
 const selected=view?.options.find(o=>o.material===material);
 const valid=!!selected&&counted.trim()!==""&&Number.isFinite(Number(counted))&&Number(counted)>=0&&Number(counted)<=1e8&&(selected.unit!=="un."||Number.isInteger(Number(counted)))&&!!note.trim();
 const load=async()=>{
  if(busy)return;setBusy(true);setMessage("");
  try{const r=await fetch(`/api/work-inventory?company=${encodeURIComponent(companyId)}&workId=${encodeURIComponent(workId)}&refresh=${Date.now()}`,{cache:"no-store"});const data=await r.json();if(!r.ok)throw Error(data.error||"Não foi possível carregar as contagens.");setView(data);setMessage("Conferência atualizada.");}
  catch(e){setView(null);setMessage(e instanceof Error?e.message:"Falha ao consultar inventário.");}finally{setBusy(false);}
 };
 const mutate=async(action:Record<string,unknown>)=>{
  if(!view||busy||!canCount)return false;setBusy(true);setMessage("");
  try{
   const r=await fetch("/api/work-inventory",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...action,companyId,workId,baseRevision:view.revision,workRevision:view.workRevision,operationalRevision:view.operationalRevision})});
   const data=await r.json();
   if(r.status===409&&data.conflict&&Array.isArray(data.records)&&Array.isArray(data.options))setView(data);
   if(!r.ok||!data.saved)throw Error(data.error||"Não foi possível confirmar a operação.");
   setView(data);setMessage(action.action==="count_create"?"Contagem registrada com sucesso.":"Decisão registrada com sucesso.");return true;
  }catch(e){setMessage(e instanceof Error?e.message:"Não foi possível confirmar a operação.");return false;}finally{setBusy(false);}
 };
 const submit=async()=>{if(!valid||!canCount)return;if(!countId.current)countId.current=crypto.randomUUID();if(await mutate({action:"count_create",countId:countId.current,material,counted:Number(counted),note})){setCounted("");setNote("");countId.current="";}};
 return <section className="work-stage-schedule"><header><div><span><ClipboardCheck size={17}/> Inventário físico da obra</span><h3>Conferência e divergências</h3></div><button type="button" disabled={busy} onClick={()=>void load()}><RefreshCw size={14}/> {view?"Atualizar":"Carregar contagens"}</button></header>
 <p>Registre quanto foi contado no local e compare ao saldo documentado no livro da base principal. A decisão libera apenas a análise da divergência; não ajusta estoque, compras, reservas ou financeiro.</p>
 {message&&<p role="status">{message}</p>}
 {view&&<>{!view.options.length?<p>Vincule a localização da obra e os produtos com unidades compatíveis no planejamento salvo.</p>:canCount&&<><div className="work-schedule-fields"><label>Material<select value={material} onChange={e=>{setMaterial(e.target.value);setCounted("");}}><option value="">Selecione</option>{view.options.map(o=><option key={o.material} value={o.material}>{o.label} · {o.productName}</option>)}</select></label><label>Quantidade física {selected?.unit??""}<input type="number" min="0" step={selected?.unit==="un."?1:0.001} value={counted} onChange={e=>setCounted(e.target.value)}/></label><label>Observação / referência de evidência<input maxLength={300} value={note} onChange={e=>setNote(e.target.value)} placeholder="Ex.: conferência presencial, referência da foto"/></label></div>
 {selected&&<p>Saldo documentado: <b>{fmt(selected.balance)} {selected.unit}</b> · {selected.movements} movimento(s). {selected.balance!==null&&valid&&<>Diferença informada: <b>{fmt(Number(counted)-selected.balance)} {selected.unit}</b>.</>}</p>}
 <button type="button" className="primary-btn" disabled={!valid||busy} onClick={()=>void submit()}>Registrar contagem</button></>}
 <div className="work-requisition-list">{view.records.length?view.records.map(r=><details key={r.id}><summary><b>{r.status}</b> · {r.evidence.label} · {fmt(r.counted)} {r.evidence.unit}</summary><p>Livro na contagem: {fmt(r.evidence.balance)} · Diferença: {fmt(r.difference)} {r.evidence.unit}</p><small>{r.createdBy} · {new Date(r.createdAt).toLocaleString("pt-BR")} · Local {r.evidence.locationId}</small><p>{r.note}</p>{r.review&&<p>{r.review.by}: {r.review.reason}</p>}{r.status==="Pendente"&&view.canReview&&canCount&&<div className="work-requisition-actions"><label>Motivo da decisão<input maxLength={300} value={reason[r.id]??""} onChange={e=>setReason(v=>({...v,[r.id]:e.target.value}))}/></label><button type="button" disabled={busy||!reason[r.id]?.trim()||r.difference===null} onClick={()=>void mutate({action:"count_review",countId:r.id,reason:reason[r.id]})}>{r.difference===0?"Confirmar contagem":"Liberar análise de ajuste"}</button><button type="button" disabled={busy||!reason[r.id]?.trim()} onClick={()=>void mutate({action:"count_reject",countId:r.id,reason:reason[r.id]})}>Rejeitar</button></div>}</details>):<p>Nenhuma contagem registrada nesta obra.</p>}</div></>}
 </section>;
}
