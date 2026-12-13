"use client";
import {loadDayPackage} from "@/lib/mobile-day-cache";
import {FieldEquipmentLookup} from "./FieldEquipmentLookup";
import { useState } from "react";
import type { MobileFieldOrder } from "@/lib/mobile-field";
import { compressFieldPhoto } from "@/lib/field-media";
import styles from "./ProARFieldMobile.module.css";
type History={id:string;date:string;service:string;diagnosis:string;report:string;before?:string;after?:string;unit?:string};
export function FieldOrderTools({order,busy,canApprove,send,scope}:{scope:string;order:MobileFieldOrder;busy:boolean;canApprove:boolean;send:(action:string,data:Record<string,unknown>)=>Promise<void>}){
  const [name,setName]=useState(""),[brand,setBrand]=useState(""),[model,setModel]=useState(""),[serial,setSerial]=useState(""),[photo,setPhoto]=useState(""),[error,setError]=useState("");
  const [kind,setKind]=useState("signature"),[reason,setReason]=useState(""),[decisions,setDecisions]=useState<Record<string,string>>({});
  const [completionReason,setCompletionReason]=useState("");
  const [historyOpen,setHistoryOpen]=useState(false);
  const [history,setHistory]=useState<History[]|null>(null),[historyId,setHistoryId]=useState(""),[historyBusy,setHistoryBusy]=useState(false);
  async function showHistory(id:string){setHistoryId(id);setHistory(null);setHistoryBusy(true);setError("");try{if(!navigator.onLine){const pack=await loadDayPackage(scope),rows=pack?.histories[order.id];if(!rows)throw new Error("Histórico não preparado neste aparelho. Conecte e use o pacote do dia na Central de sincronização.");if(id)throw new Error("Offline: consulte o histórico do cliente desta OS. O filtro por equipamento exige conexão.");setHistory(rows);return;}const response=await fetch(`/api/mobile/orders?orderId=${encodeURIComponent(order.id)}${id?`&equipmentId=${encodeURIComponent(id)}`:"&view=customer-history"}`,{cache:"no-store"});const body=await response.json();if(!response.ok)throw new Error(body.error);setHistory(body.history);}catch(e){setError(e instanceof Error?e.message:"Histórico indisponível.");}finally{setHistoryBusy(false);}}
  return <>
    {error&&<p role="alert" className={styles.warning}>{error}</p>}
    <details className={styles.journeyPanel}><summary>Cadastrar equipamento nesta OS</summary>
      <p>O cadastro será vinculado ao cliente e local deste atendimento.</p>
      <label className={styles.formLabel}>Identificação do equipamento<input value={name} onChange={e=>setName(e.target.value)} maxLength={150}/></label>
      <label className={styles.formLabel}>Marca<input value={brand} onChange={e=>setBrand(e.target.value)} maxLength={100}/></label>
      <label className={styles.formLabel}>Modelo<input value={model} onChange={e=>setModel(e.target.value)} maxLength={100}/></label>
      <label className={styles.formLabel}>Número de série<input value={serial} onChange={e=>setSerial(e.target.value)} maxLength={120}/></label>
      <label className={styles.formLabel}>Foto de identificação • câmera ou galeria<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const file=e.target.files?.[0];if(file)void compressFieldPhoto(file).then(setPhoto).catch(e=>setError(e.message));}}/></label>
      {photo&&<div><img src={photo} alt="Prévia do equipamento" width={140}/><button type="button" className={styles.secondaryAction} disabled={busy} onClick={()=>setPhoto("")}>Remover foto do envio</button></div>}
      <button type="button" disabled={busy||!name.trim()||!photo} className={styles.primaryAction} onClick={()=>void send("register-equipment",{equipment:{name,brand,model,serialNumber:serial,photo}})}>Cadastrar e vincular equipamento</button>
    </details>
    <details className={styles.journeyPanel}><summary>Revisão supervisionada da conclusão</summary><p>A aprovação confere os registros salvos; não autoriza trabalho nem encerra a OS. Alterações das evidências invalidam a aprovação.</p>{order.fieldCompletionReviewRequired?<p>Revisão obrigatória • {order.fieldCompletionReview?.status==="accepted"?"Aceita":order.fieldCompletionReview?.status==="returned"?"Devolvida":order.fieldCompletionReview?.status==="pending"?"Pendente":"Ainda não solicitada"}</p>:canApprove&&<button type="button" className={styles.secondaryAction} disabled={busy} onClick={()=>{if(window.confirm("Exigir revisão independente para concluir esta OS?"))void send("require-completion-review",{});}}>Exigir revisão nesta OS</button>}{order.fieldCompletionReview&&<p>Autor: {order.fieldCompletionReview.requestedBy}{order.fieldCompletionReview.decidedBy?" • Revisor: "+order.fieldCompletionReview.decidedBy:""}{order.fieldCompletionReview.reason?" • "+order.fieldCompletionReview.reason:""}</p>}{canApprove&&order.fieldCompletionReview?.status==="pending"&&<><label className={styles.formLabel}>Justificativa da decisão<textarea maxLength={1000} value={completionReason} onChange={e=>setCompletionReason(e.target.value)}/></label>{["Aprovado","Rejeitado"].map(decision=><button key={decision} type="button" disabled={busy||completionReason.trim().length<10} className={styles.secondaryAction} onClick={()=>{if(window.confirm("Confirma a decisão sobre as evidências registradas?"))void send("decide-completion-review",{decision,reason:completionReason});}}>{decision==="Aprovado"?"Aceitar conferência":"Devolver para revisão"}</button>)}</>}</details>
    <details className={styles.journeyPanel}><summary>Exceções e aprovação do gestor</summary>
      <p>Cliente ausente ou recusa de assinatura: registre o motivo. A dispensa de assinatura só vale após aprovação. O equipamento é opcional.</p>
      <label className={styles.formLabel}>Requisito<select value={kind} onChange={e=>setKind(e.target.value)}><option value="signature">Assinatura do cliente</option></select></label>
      <label className={styles.formLabel}>Justificativa<textarea value={reason} onChange={e=>setReason(e.target.value)} maxLength={1000}/></label>
      <button type="button" className={styles.secondaryAction} disabled={busy||reason.trim().length<10} onClick={()=>void send("request-exception",{kind,reason})}>Solicitar aprovação</button>
      {(order.fieldExceptions||[]).map(item=><article key={item.id} className={styles.detailCard}><strong>{item.kind==="signature"?"Assinatura":"Equipamento"} • {item.status}</strong><p>{item.reason}</p><small>Solicitado por {item.requestedBy}</small>{item.decisionReason&&<p>Decisão de {item.decidedBy}: {item.decisionReason}</p>}{canApprove&&item.status==="Pendente"&&<><label className={styles.formLabel}>Justificativa da decisão<textarea maxLength={1000} value={decisions[item.id]||""} onChange={e=>setDecisions({...decisions,[item.id]:e.target.value})}/></label>{["Aprovado","Rejeitado"].map(decision=><button key={decision} type="button" disabled={busy||(decisions[item.id]||"").trim().length<10} className={styles.secondaryAction} onClick={()=>void send("decide-exception",{exceptionId:item.id,decision,reason:decisions[item.id]})}>{decision==="Aprovado"?"Aprovar exceção":"Rejeitar exceção"}</button>)}</>}</article>)}
    </details>
    <details className={styles.journeyPanel} onToggle={event=>setHistoryOpen(event.currentTarget.open)}><summary>Histórico do cliente e equipamentos</summary>
      {historyOpen&&<FieldEquipmentLookup options={order.equipmentOptions||[]} disabled={busy||historyBusy} onFound={id=>void showHistory(id)}/>}<p>A leitura não altera a etiqueta. A consulta utiliza o histórico real autorizado desta OS. Etiquetas públicas com token podem ser abertas pelo leitor do próprio celular.</p>
      <button type="button" className={styles.secondaryAction} disabled={historyBusy} onClick={()=>void showHistory("")}>Últimos atendimentos do cliente • sem exigir equipamento</button>
      {(order.equipmentOptions||[]).map(item=><button key={item.id} type="button" className={styles.secondaryAction} disabled={historyBusy} onClick={()=>void showHistory(item.id)}>Consultar {item.label}</button>)}
      {!order.equipmentOptions?.length&&<p>Consulte os atendimentos do cliente pelo botão acima. O vínculo com equipamento é opcional.</p>}
      {historyBusy&&<p role="status">Carregando histórico…</p>}
      {history&&<><p>{history.length} atendimento(s) anterior(es) • {historyId||"Cliente desta OS"}</p>{history.map(item=><article className={styles.detailCard} key={item.id}><strong>{item.id} • {new Date(item.date).toLocaleDateString("pt-BR")}</strong><p>{item.service}</p><p>Diagnóstico: {item.diagnosis||"Não registrado"}</p><p>Serviço: {item.report||"Não registrado"}</p>{item.before&&<a href={item.before} download={`${item.id}-antes.jpg`}>Baixar foto antes</a>}{item.after&&<a href={item.after} download={`${item.id}-depois.jpg`}>Baixar foto depois</a>}</article>)}</>}
    </details>
  </>;
}
