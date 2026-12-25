"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {Radio,RefreshCw} from "lucide-react";
import {receptionHealth} from "@/lib/chatdesk-reception-health";
import {mailboxReceptionSignal,type WhatsAppIntegrationHealth,type MailIntegrationHealth} from "@/lib/integration-reception-monitor";
import styles from "./workspace.module.css";
import {formatWhatsAppNumber} from "./useWhatsAppAccounts";
const date=(value:string|null)=>value&&Number.isFinite(Date.parse(value))?new Date(value).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}):"Não confirmada";
type Result={whatsapp:WhatsAppIntegrationHealth[]|null;mail:MailIntegrationHealth[]|null};
export function IntegrationReceptionMonitor({companyId}:{companyId:string}){
 const [result,setResult]=useState<Result|null>(null),[busy,setBusy]=useState(false);
 const active=useRef<AbortController|null>(null);
 const check=useCallback(async()=>{
  if(active.current)return;
  const controller=new AbortController();active.current=controller;setBusy(true);setResult(null);
  async function query(path:string){
   try{const r=await fetch(path,{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal});const data=await r.json();return r.ok&&data.companyId===companyId&&Array.isArray(data.rows)?data.rows:null;}catch{return null;}
  }
  try{const [whatsapp,mail]=await Promise.all([query("/api/atendimento/integracoes"),query("/api/atendimento/webmail?health=1")]);if(!controller.signal.aborted)setResult({whatsapp,mail});}
  finally{if(active.current===controller){active.current=null;if(!controller.signal.aborted)setBusy(false);}}
 },[companyId]);
 useEffect(()=>{
  void check();
  const timer=window.setInterval(()=>{if(!document.hidden)void check();},120000);
  return ()=>{window.clearInterval(timer);active.current?.abort();active.current=null;};
 },[check]);
 return <section className={styles.panel} aria-label="Monitor de recebimento por conta">
  <h3><Radio size={17}/> Monitor por número e caixa de e-mail</h3>
  <p>Atualização a cada dois minutos com esta aba visível. Somente leitura: não envia, não reconecta e não altera configurações. Horários de Brasília.</p>
  <button type="button" onClick={()=>void check()} disabled={busy}><RefreshCw size={15}/>{busy?"Consultando…":"Atualizar monitor"}</button>
  {result&&<>
   <h4>WhatsApp por canal</h4>
   {result.whatsapp===null?<p role="status">Consulta indisponível, sem diagnóstico confirmado.</p>:result.whatsapp.map(row=>{
    const health=row.conflict?{tone:"warning",title:"Número duplicado nos canais",detail:"Não é possível atribuir as entradas com segurança."}:row.connection==="not_configured"?{tone:"info",title:"Canal não configurado",detail:"Não representa falha de uma conexão existente."}:receptionHealth(row);
    return <div key={row.channel} className={styles.receptionHealth} data-status-tone={health.tone}>
     <strong>{row.channel==="principal"?"Instância principal":"Canal "+row.channel} · {row.accountNumber?formatWhatsAppNumber(row.accountNumber):"Número não confirmado"}</strong><p>{health.title} — {health.detail}</p>
     <small>Última entrada de origem comprovada: {date(row.lastInbound)}{row.partial?" (amostra parcial)":""}; {row.unverifiedCount>0?row.unverifiedCount+" entradas sem origem compatível na amostra; ":""}consulta: {date(row.checkedAt)}.</small>
    </div>;
   })}
   <h4>Caixas de e-mail deste operador</h4>
   {result.mail===null?<p role="status">Consulta de e-mail indisponível.</p>:result.mail.length===0?<p>Nenhuma conta disponível na sessão deste operador.</p>:result.mail.map(row=>{
    const signal=mailboxReceptionSignal(row);
    return <div key={row.id} className={styles.receptionHealth} data-status-tone={signal.tone}><strong>{row.address}</strong><p>{signal.title} — {signal.detail}</p><small>Última data interna IMAP das últimas 12 mensagens: {date(row.lastInbound)}; consulta: {date(row.checkedAt)}.</small></div>;
   })}
  </>}
 </section>;
}