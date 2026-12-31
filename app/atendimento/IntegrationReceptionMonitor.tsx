"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {Radio,RefreshCw,MessageCircle,Mail} from "lucide-react";
import {receptionHealth} from "@/lib/chatdesk-reception-health";
import {mailboxReceptionSignal,monitorCheckState,monitorCheckLabel,type MonitorCheckState,type WhatsAppIntegrationHealth,type MailIntegrationHealth} from "@/lib/integration-reception-monitor";
import styles from "./workspace.module.css";
import compact from "./ia-admin-compact.module.css";
import {formatWhatsAppNumber} from "./useWhatsAppAccounts";
const date=(value:string|null)=>value&&Number.isFinite(Date.parse(value))?new Date(value).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}):"Não confirmada";
type Checked<T>={rows:T[]|null;state:MonitorCheckState;durationMs:number};
type Result={whatsapp:Checked<WhatsAppIntegrationHealth>;mail:Checked<MailIntegrationHealth>;checkedAt:string};
const elapsed=(start:number)=>Math.max(0,Math.round(performance.now()-start));
type AccountIdentity={channel:string;accountNumber?:string;conflict?:boolean;label?:string};
type MonitorProps={companyId:string;accounts?:AccountIdentity[];accountsAvailable?:boolean;defaultAccountNumber?:string};
const physicalLabel=(channel:string)=>channel==="principal"?"Conexão física principal":"Conexão física "+channel;
const connectionLabel:Record<WhatsAppIntegrationHealth["connection"],string>={open:"Aberta",closed:"Fechada ou aguardando pareamento",unknown:"Não confirmada",not_configured:"Não configurada"};
const webhookLabel:Record<WhatsAppIntegrationHealth["webhook"],string>={configured:"Confirmado",needs_setup:"Requer configuração",unknown:"Não confirmado"};
function IntegrationReceptionMonitorInner({companyId,accounts=[],accountsAvailable=false,defaultAccountNumber}:MonitorProps){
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
 return <section className={`${styles.panel} ${styles.connectionMonitor} ${compact.compactPanel}`} aria-label="Monitor de recebimento por conta">
  <header className={`${styles.connectionMonitorHeader} ${compact.compactHeader}`}><div><h3><Radio size={17}/> Monitor por número e caixa de e-mail</h3><small>Somente leitura · Horários de Brasília · Atualização a cada dois minutos com esta aba visível.</small></div><button type="button" onClick={()=>void check()} disabled={busy}><RefreshCw size={15}/>{busy?"Consultando…":"Atualizar monitor"}</button></header>
  <p>Nome da função, conexão física e última entrada comprovada são informações distintas. A consulta não comprova todas as entregas, não envia mensagens e não reconecta números.</p>
  {result&&<>
   <small>Verificação concluída: {date(result.checkedAt)}.</small>
   <h4>WhatsApp por número</h4>
   <p role="status">{monitorCheckLabel(result.whatsapp.state)} • {(result.whatsapp.durationMs/1000).toLocaleString("pt-BR",{maximumFractionDigits:1})} s</p>
   {result.whatsapp.rows===null?null:result.whatsapp.rows.length===0?<p>Nenhum canal disponível ao perfil.</p>:<div className={`${styles.connectionAccountGrid} ${compact.connectionList}`} data-compact-connection-list="">{result.whatsapp.rows.map(row=>{
    const health=row.conflict?{tone:"warning",title:"Número duplicado nos canais",detail:"Não é possível atribuir as entradas com segurança."}:row.connection==="not_configured"?{tone:"info",title:"Canal não configurado",detail:"Não representa falha de uma conexão existente."}:receptionHealth(row);
    const number=!row.conflict&&row.accountNumber?row.accountNumber:undefined;
    const matches=accountsAvailable&&number?accounts.filter(account=>!account.conflict&&account.accountNumber===number):[];
    const identity=matches.length===1&&matches[0].channel===row.channel?matches[0]:undefined;
    const identityMismatch=accountsAvailable&&number&&accounts.some(account=>account.channel===row.channel&&account.accountNumber&&account.accountNumber!==number);
    const lastInbound=number&&row.queueChecked?row.lastInbound:null;
    return <article key={row.channel} className={`${styles.connectionAccountCard} ${compact.connectionRow}`} data-connection-channel={row.channel} data-status-tone={health.tone}>
     <header><span className={compact.recordAvatar} data-tone={health.tone} aria-hidden="true"><MessageCircle size={18}/></span><div><strong>{identity?.label||"Função não identificada"}</strong><span>{number?formatWhatsAppNumber(number):"Número não confirmado"}</span></div><b className={styles.connectionState} data-status-tone={health.tone}>{health.title}</b></header>
     <ul><li><span>Conexão</span><strong>{physicalLabel(row.channel)} · {connectionLabel[row.connection]}</strong></li><li><span>Recebimento</span><strong>{webhookLabel[row.webhook]}</strong></li><li><span>Última entrada de origem comprovada</span><strong>{date(lastInbound)}{row.partial?" (amostra parcial)":""}</strong></li></ul>
     {identity&&defaultAccountNumber===number&&<small>Caixa inicial da Central (preferência de navegação)</small>}
     {identityMismatch&&<small role="status">A identificação e o monitor divergem. A função só é exibida quando o número e a conexão coincidem.</small>}
     <details><summary>Detalhes da verificação</summary><p>{health.detail}</p><small>{row.unverifiedCount>0?row.unverifiedCount+" entradas sem origem compatível na amostra; ":""}Consulta: {date(row.checkedAt)}.</small></details>
    </article>;
   })}</div>}
   <h4>Caixas de e-mail deste operador</h4>
   <p role="status">{monitorCheckLabel(result.mail.state)} • {(result.mail.durationMs/1000).toLocaleString("pt-BR",{maximumFractionDigits:1})} s</p>
   {result.mail.rows===null?null:result.mail.rows.length===0?<p>Nenhuma conta disponível na sessão deste operador.</p>:result.mail.rows.map(row=>{
    const signal=mailboxReceptionSignal(row);
    return <article key={row.id} className={compact.recordRow} data-status-tone={signal.tone}><span className={compact.recordAvatar} data-tone={signal.tone} aria-hidden="true"><Mail size={16}/></span><div><strong>{row.address}</strong><small>{signal.detail}</small><small>Última data interna IMAP das últimas 12 mensagens: {date(row.lastInbound)}; consulta: {date(row.checkedAt)}.</small></div><span className={compact.statePill} data-tone={signal.tone}>{signal.title}</span></article>;
   })}
  </>}
 </section>;
}
// Never reuse a prior company's monitor state during a tenant switch.
export function IntegrationReceptionMonitor(props:MonitorProps){
 return <IntegrationReceptionMonitorInner key={props.companyId} {...props}/>;
}
