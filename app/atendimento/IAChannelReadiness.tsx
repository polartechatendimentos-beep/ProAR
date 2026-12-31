"use client";
import {iaChannelReadiness,type ChannelReadinessState,type AdditionalPilotStatus} from "@/lib/proar-ia-channel-readiness";
import type {LocalChatSettings} from "@/lib/chatdesk-local";
import {formatWhatsAppNumber} from "./useWhatsAppAccounts";
import styles from "./workspace.module.css";
import compact from "./ia-admin-compact.module.css";
import {MessageCircle} from "lucide-react";
const labels:Record<ChannelReadinessState,[string,string]>={unverified:["Não confirmado","#94a3b8"],conflict:["Conflito de conexão","#ef4444"],assisted:["IA assistida","#38bdf8"],paused:["Automação pausada","#94a3b8"],pilot:["Piloto restrito","#f59e0b"],enabled:["Automação configurada","#8b5cf6"]};
export function IAChannelReadiness({companyId,accounts,available,settings,onRefresh}:{companyId:string;accounts:{channel:string;accountNumber?:string;conflict?:boolean;label?:string;pilotStatus?:AdditionalPilotStatus}[];available:boolean;settings?:LocalChatSettings;onRefresh:()=>void}){
 const rows=iaChannelReadiness(companyId,accounts,available,settings);
 return <section className={`${styles.panel} ${compact.compactPanel}`} aria-label="ProAR IA por número" style={{display:"grid",gap:4}}>
  <h2>ProAR IA por número</h2><small>Configurações salvas e números confirmados. Não modifica regras nem envia mensagens.</small>
  <div className={compact.readinessList} data-compact-readiness-list="">
  {rows.map(room=>{const [label,color]=labels[room.state];return <article key={room.channel} className={`${styles.routingReview} ${compact.readinessRow}`} style={{borderLeft:"3px solid "+color,margin:0}}>
   <span className={compact.recordAvatar} data-tone="purple" aria-hidden="true"><MessageCircle size={17}/></span><div><strong>{room.label}</strong><small>{formatWhatsAppNumber(room.number)}</small></div><strong className={styles.iaReadinessBadge} data-readiness-state={room.state}>{label}</strong><small>{room.description}</small>
   {["pilot","enabled"].includes(room.state)&&<small>Preços: {room.prices?"selecionados para conferência":"não habilitados"} · Agenda: {room.booking?"confirmação autônoma configurada":"revisão humana"}</small>}
  </article>;})}
  </div><button type="button" data-ia-readiness-refresh="" onClick={onRefresh} style={{width:"fit-content"}}>Atualizar números</button>
  <small>O nome Caixa principal é apenas uma preferência de navegação. Não altera qual conexão executa a automação. Confirme a entrega real antes de ampliar o piloto.</small>
 </section>;
}
