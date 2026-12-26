"use client";
import {useMemo} from "react";
import {Sparkles,ShieldCheck} from "lucide-react";
import {attendanceCopilot} from "@/lib/proar-attendance-copilot";
import type {ChatConversation} from "@/lib/chatdesk-local";
import styles from "@/components/ChatGPTAssistant.module.css";
export function AttendanceCopilot({chat,companyId,channel,accountNumber,canDraft,onDraft}:{chat:ChatConversation;companyId:string;channel:string;accountNumber?:string;canDraft:boolean;onDraft:(value:string)=>void}){
 const result=useMemo(()=>attendanceCopilot(chat,companyId,channel,accountNumber),[chat,companyId,channel,accountNumber]);
 return <details className={styles.copilot}><summary><Sparkles size={15}/> ProAR IA • Sugestão contextual</summary><div className={styles.copilotBody}><small><ShieldCheck size={13}/> Apenas o histórico confirmado deste número. Nada enviado.</small><p>{result.reason}</p>{result.summary&&<div><strong>Resumo do contato</strong><p>{result.summary}</p></div>}{result.reply&&<><blockquote>{result.reply}</blockquote><button type="button" disabled={!canDraft||result.state!=="ready"} onClick={()=>onDraft(result.reply!)}>Inserir na resposta para revisar</button></>}{result.technicalLookup&&<a href="/?tab=base-tecnica" target="_blank" rel="noreferrer">Consultar Acervo Técnico</a>}</div></details>;
}
