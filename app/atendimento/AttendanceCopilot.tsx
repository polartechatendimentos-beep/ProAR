"use client";
import {useMemo} from "react";
import {Sparkles,ShieldCheck} from "lucide-react";
import {attendanceCopilot} from "@/lib/proar-attendance-copilot";
import type {ChatConversation} from "@/lib/chatdesk-local";
import {AttendanceMediaReview} from "./AttendanceMediaReview";
import {AttendanceSystemLookup} from "./AttendanceSystemLookup";
import {AttendancePostSale} from "./AttendancePostSale";
import {postSaleQuestion} from "@/lib/proar-attendance-postsale";
import {AttendanceFinanceLookup} from "./AttendanceFinanceLookup";
import {financeQuestion} from "@/lib/proar-attendance-finance";
import {AttendanceCommercialLookup} from "./AttendanceCommercialLookup";
import {commercialSeed} from "@/lib/proar-attendance-commercial";
import {TechnicalCodeLookup} from "@/components/TechnicalCodeLookup";
import styles from "@/components/ChatGPTAssistant.module.css";
export function AttendanceCopilot({chat,companyId,channel,accountNumber,canDraft,onDraft,onActions}:{chat:ChatConversation;companyId:string;channel:string;accountNumber?:string;canDraft:boolean;onDraft:(value:string)=>void;onActions?:()=>void}){
 const result=useMemo(()=>attendanceCopilot(chat,companyId,channel,accountNumber),[chat,companyId,channel,accountNumber]);
 const current=chat.messages.find(m=>m.id===result.eventId&&m.direction==="in");
 const financial=financeQuestion(current?.text||"");
 const commercial=useMemo(()=>commercialSeed(current?.text||""),[current?.text]);
 const relevant=Boolean(result.state==="ready"&&result.eventId&&accountNumber&&(result.summary&&!result.summary.startsWith("Não há dados")||/\b(os|ordem de servi[cç]o|agend|visita|status|atendimento|servi[cç]o|manuten|instala|higien)/i.test(current?.text||"")));
 return <details className={styles.copilot}><summary><Sparkles size={15}/> ProAR IA • Sugestão contextual</summary><div className={styles.copilotBody}><small><ShieldCheck size={13}/> Apenas o histórico confirmado deste número. Nada enviado.</small><p>{result.reason}</p>{result.summary&&<div><strong>Resumo do contato</strong><p>{result.summary}</p></div>}{relevant&&accountNumber&&result.eventId&&<AttendanceSystemLookup key={JSON.stringify([companyId,channel,accountNumber,chat.phone,result.eventId])} companyId={companyId} channel={channel} accountNumber={accountNumber} phone={chat.phone} eventId={result.eventId} canDraft={canDraft} onDraft={onDraft} onActions={onActions}/>} {result.state==="ready"&&commercial.relevant&&accountNumber&&result.eventId&&<AttendanceCommercialLookup key={JSON.stringify([companyId,channel,accountNumber,chat.phone,result.eventId])} companyId={companyId} channel={channel} accountNumber={accountNumber} phone={chat.phone} eventId={result.eventId} seed={commercial} canDraft={canDraft} onDraft={onDraft}/>} {result.state==="ready"&&financial&&accountNumber&&result.eventId&&<AttendanceFinanceLookup key={JSON.stringify([companyId,channel,accountNumber,chat.phone,result.eventId])} companyId={companyId} channel={channel} accountNumber={accountNumber} phone={chat.phone} eventId={result.eventId} canDraft={canDraft} onDraft={onDraft}/>} {result.state==="ready"&&accountNumber&&result.eventId&&postSaleQuestion(current?.text||"")&&<AttendancePostSale key={JSON.stringify([companyId,channel,accountNumber,chat.phone,result.eventId])} companyId={companyId} channel={channel} accountNumber={accountNumber} phone={chat.phone} eventId={result.eventId}/>} {result.state==="ready"&&accountNumber&&current&&(current.mediaKind==="áudio"||current.mediaKind==="foto")&&<AttendanceMediaReview key={JSON.stringify([companyId,channel,accountNumber,chat.phone,current.id])} companyId={companyId} channel={channel} accountNumber={accountNumber} phone={chat.phone} messageId={current.id} kind={current.mediaKind==="áudio"?"audio":"photo"} canDraft={canDraft}/>} {result.reply&&<><blockquote>{result.reply}</blockquote><button type="button" disabled={!canDraft||result.state!=="ready"} onClick={()=>onDraft(result.reply!)}>Inserir na resposta para revisar</button></>}{result.technicalLookup&&<details open={Boolean(result.technicalFields?.brand&&result.technicalFields?.code&&result.technicalFields?.model)}><summary>Pesquisar no Acervo Técnico</summary><TechnicalCodeLookup key={JSON.stringify([companyId,accountNumber,chat.phone,result.eventId])} companyId={companyId} initialFields={result.technicalFields} autoLookup={Boolean(result.technicalFields?.brand&&result.technicalFields?.code&&result.technicalFields?.model)}/></details>}</div></details>;
}
