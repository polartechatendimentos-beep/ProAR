"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {Radio,RefreshCw} from "lucide-react";
import {receptionHealth} from "@/lib/chatdesk-reception-health";
import {mailboxReceptionSignal,monitorCheckState,monitorCheckLabel,type MonitorCheckState,type WhatsAppIntegrationHealth,type MailIntegrationHealth} from "@/lib/integration-reception-monitor";
import styles from "./workspace.module.css";
import {formatWhatsAppNumber} from "./useWhatsAppAccounts";
const date=(value:string|null)=>value&&Number.isFinite(Date.parse(value))?new Date(value).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}):"Não confirmada";
type Checked<T>={rows:T[]|null;state:MonitorCheckState;durationMs:number};
type Result={whatsapp:Checked<WhatsAppIntegrationHealth>;mail:Checked<MailIntegrationHealth>;checkedAt:string};
const elapsed=(start:number)=>Math.max(0,Math.round(performance.now()-start));
function IntegrationReceptionMonitorInner({companyId}:{companyId:string}){
 const [result,setResult]=useState<Result|null>(null),[busy,setBusy]=useState(false);
 const active=useRef<AbortController|null>(null);
 const check=useCallback(async()=>{
  if(active.current)return;
  const controller=new AbortController();active.current=controller;setBusy(true);setResult(null);
  async function query<T>(path:string):Promise<Checked<T>>{
   const started=performance.now(),request=new AbortController();
   let timedOut=false,status:number|null=null;
   const abort=()=>request.abort();controller.signal.addEventListener("abort",abort,{once:true});
   if(controller.signal.aborted)abort();
   const timer=window.setTimeout(()=>{timedOut=true;request.abort();},65000);
   try{
    const r=await fetch(path,{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:request.signal});status=r.status;
    if(!r.ok)return {rows:null,state:monitorCheckState(status,false),durationMs:elapsed(started)};
    const data=await r.json(),valid=data?.companyId===companyId&&Array.isArray(data.rows);
    const state=monitorCheckState(status,valid,timedOut);
    return {rows:state==="verified"?data.rows:null,state,durationMs:elapsed(started)};
   }catch{return {rows:null,state:monitorCheckState(status,false,timedOut),durationMs:elapsed(started)};}
   finally{window.clearTimeout(timer);controller.signal.removeEventListener("abort",abort);}
  }
  try{const [whatsapp,mail]=await Promise.all([query<WhatsAppIntegrationHealth>("/api/atendimento/integracoes"),query<MailIntegrationHealth>("/api/atendimento/webmail?health=1")]);if(active.current===controller&&!controller.signal.aborted)setResult({whatsapp,mail,checkedAt:new Date().toISOString()});}
  finally{if(active.current===controller){active.current=null;if(!controller.signal.aborted)setBusy(false);}}
 },[companyId]);
 useEffect(()=>{
  void check();
  const refresh=()=>{if(!document.hidden)void check();};
  const timer=window.setInterval(refresh,120000);
  document.addEventListener("visibilitychange",refresh);
  return ()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",refresh);active.current?.abort();active.current=null;};
 },[check]);
 return <section className={styles.panel} aria-label="Monitor de recebimento por conta">
  <h3><Radio size={17}/> Monitor por número e caixa de e-mail</h3>
  <p>Atualização a cada dois minutos com esta aba visível e ao retornar a ela. O tempo indicado é o da consulta, não o prazo de entrega de mensagem. Somente leitura: não envia, não reconecta e não altera configurações. Horários de Brasília.</p>
  <button type="button" onClick={()=>void check()} disabled={busy}><RefreshCw size={15}/>{busy?"Consultando…":"Atualizar monitor"}</button>
  {result&&<>
   <small>Verificação concluída: {date(result.checkedAt)}.</small>
   <h4>WhatsApp por canal</h4>
   <p role="status">{monitorCheckLabel(result.whatsapp.state)} • {(result.whatsapp.durationMs/1000).toLocaleString("pt-BR",{maximumFractionDigits:1})} s</p>
   {result.whatsapp.rows===null?null:result.whatsapp.rows.length===0?<p>Nenhum canal disponível ao perfil.</p>:result.whatsapp.rows.map(row=>{
    const health=row.conflict?{tone:"warning",title:"Número duplicado nos canais",detail:"Não é possível atribuir as entradas com segurança."}:row.connection==="not_configured"?{tone:"info",title:"Canal não configurado",detail:"Não representa falha de uma conexão existente."}:receptionHealth(row);
    return <div key={row.channel} className={styles.receptionHealth} data-status-tone={health.tone}>
     <strong>{row.channel==="principal"?"Instância principal":"Canal "+row.channel} · {row.accountNumber?formatWhatsAppNumber(row.accountNumber):"Número não confirmado"}</strong><p>{health.title} — {health.detail}</p>
     <small>Última entrada de origem comprovada: {date(row.lastInbound)}{row.partial?" (amostra parcial)":""}; {row.unverifiedCount>0?row.unverifiedCount+" entradas sem origem compatível na amostra; ":""}consulta: {date(row.checkedAt)}.</small>
    </div>;
   })}
   <h4>Caixas de e-mail deste operador</h4>
   <p role="status">{monitorCheckLabel(result.mail.state)} • {(result.mail.durationMs/1000).toLocaleString("pt-BR",{maximumFractionDigits:1})} s</p>
   {result.mail.rows===null?null:result.mail.rows.length===0?<p>Nenhuma conta disponível na sessão deste operador.</p>:result.mail.rows.map(row=>{
    const signal=mailboxReceptionSignal(row);
    return <div key={row.id} className={styles.receptionHealth} data-status-tone={signal.tone}><strong>{row.address}</strong><p>{signal.title} — {signal.detail}</p><small>Última data interna IMAP das últimas 12 mensagens: {date(row.lastInbound)}; consulta: {date(row.checkedAt)}.</small></div>;
   })}
  </>}
 </section>;
}
// Never reuse a prior company's monitor state during a tenant switch.
export function IntegrationReceptionMonitor({companyId}:{companyId:string}){
 return <IntegrationReceptionMonitorInner key={companyId} companyId={companyId}/>;
}
