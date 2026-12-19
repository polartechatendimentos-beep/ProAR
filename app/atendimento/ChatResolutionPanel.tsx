"use client";
import {useState} from "react";
import {isResolutionOutcome,resolutionOutcomes,summarizeChatResolution,type ResolutionOutcome} from "@/lib/chatdesk-resolution";
import type {ChatConversation} from "@/lib/chatdesk-local";
import styles from "./workspace.module.css";

export function ChatResolutionForm({chat,disabled,onClose}:{chat:ChatConversation;disabled:boolean;onClose:(outcome:ResolutionOutcome,revision:number)=>void}){
 const [selection,setSelection]=useState<{outcome:ResolutionOutcome;revision:number}|null>(null);
 const changed=!!selection&&selection.revision!==chat.revision;
 if(chat.stage==="Concluído"){
  const record=chat.lastResolution;
  return <p>Resultado: {record?.at===chat.lastClosedAt&&record&&isResolutionOutcome(record.outcome)?resolutionOutcomes[record.outcome]:"Não informado"}.</p>;
 }
 return <div className={styles.actions}>
  <label>Resultado do atendimento<select value={changed?"":selection?.outcome??""} disabled={disabled} onChange={event=>setSelection(isResolutionOutcome(event.target.value)?{outcome:event.target.value,revision:chat.revision}:null)}>
   <option value="">Escolher resultado</option>
   <option value="resolved">{resolutionOutcomes.resolved}</option>
   <option value="unresolved">{resolutionOutcomes.unresolved}</option>
  </select></label>
  <button type="button" disabled={disabled||!selection||changed} onClick={()=>{if(selection&&!changed)onClose(selection.outcome,selection.revision);}}>Concluir com resultado</button>
  {changed&&<small role="status">A conversa mudou. Confira as mensagens e selecione o resultado novamente.</small>}
 </div>;
}

export function ChatResolutionPanel({chats,company,now,partial}:{chats:ChatConversation[];company:string;now:number;partial:boolean}){
 const stats=summarizeChatResolution(chats,company,now,partial);
 return <section className={styles.panel} aria-label="Resultados do atendimento">
  <h3>Resultados dos últimos 7 dias</h3>
  <p>Amostra de {stats.sampleSize} conversas carregadas no WhatsApp principal{stats.partial?" (fila parcial)":""}.</p>
  <ul>
   <li><strong>{stats.closed}</strong> encerradas na janela</li>
   <li><strong>{stats.resolved}</strong> resolvidas, conforme registro da equipe</li>
   <li><strong>{stats.unresolved}</strong> encerradas sem resolver</li>
   <li><strong>{stats.unclassified}</strong> sem resultado registrado</li>
  </ul>
  {stats.withoutDate>0&&<p>{stats.withoutDate} conversas concluídas sem data confiável ficaram fora da contagem.</p>}
  <small>Encerramento não comprova resolução. A pesquisa de satisfação do cliente é apurada separadamente.</small>
 </section>;
}
