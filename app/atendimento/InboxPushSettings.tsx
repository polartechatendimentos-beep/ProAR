"use client";
import {useEffect,useState} from "react";
type Status={enabled:boolean;publicKey?:string;active?:boolean;until?:number|null;showDetails?:boolean;reason?:string};
const endpoint="/api/atendimento/webmail/push";
function decodeKey(key:string){const value=key.replace(/-/g,"+").replace(/_/g,"/");return Uint8Array.from(atob(value+"=".repeat((4-value.length%4)%4)),c=>c.charCodeAt(0));}
export function InboxPushSettings({companyId}:{companyId:string}){
 const [status,setStatus]=useState<Status|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[mail,setMail]=useState(false),[consent,setConsent]=useState(false),[details,setDetails]=useState(false),[refresh,setRefresh]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();
  fetch(endpoint,{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal}).then(async r=>{if(!r.ok)throw Error();return r.json();}).then(d=>{if(!controller.signal.aborted){setStatus(d);setDetails(d.showDetails===true);setNotice("");}}).catch(()=>{if(!controller.signal.aborted)setNotice("Não foi possível consultar notificações em segundo plano.");});
  return ()=>controller.abort();
 },[companyId,refresh]);
 async function activate(){
  if(busy||!status?.publicKey||!consent)return;
  if(!("Notification" in window)||!("serviceWorker" in navigator)||!("PushManager" in window)){setNotice("Este navegador não oferece Web Push. Use o ProAR instalado em um navegador compatível.");return;}
  setBusy(true);setNotice("");
  try{
   const permission=await Notification.requestPermission();
   if(permission!=="granted")throw Error("Permissão de notificações não concedida. Confira as configurações do navegador.");
   await navigator.serviceWorker.register("/sw.js",{scope:"/"});
   const worker=await navigator.serviceWorker.ready;
   const key=decodeKey(status.publicKey);
   let sub=await worker.pushManager.getSubscription();
   if(sub){const current=sub.options.applicationServerKey;if(!current||new Uint8Array(current).join(",")!==key.join(","))throw Error("Existe outra inscrição neste navegador. Desative-a nas configurações do site antes de continuar.");}
   else sub=await worker.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
   const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({action:"enable",endpoint:sub.endpoint,keys:sub.toJSON().keys,includeMail:mail,showDetails:details,consent:true})});
   const data=await r.json();if(!r.ok||!data.active)throw Error(data.error||"Inscrição não confirmada.");
   setStatus({...status,active:true,until:data.until,showDetails:details});setNotice("Inscrição autorizada. A entrega depende do navegador, conexão e processamento do servidor. Nenhum teste de entrega foi realizado.");
  }catch(e){setNotice(e instanceof Error?e.message:"Não foi possível ativar notificações.");}
  finally{setBusy(false);}
 }
 async function sendTest(){
  if(busy||!status?.active)return;setBusy(true);setNotice("");
  try{
   if(!("serviceWorker" in navigator)||!("Notification" in window)||Notification.permission!=="granted")throw Error("Autorize as notificações deste navegador primeiro.");
   const worker=await navigator.serviceWorker.getRegistration("/");
   const sub=await worker?.pushManager.getSubscription();
   if(!sub)throw Error("Este aparelho não possui inscrição. Ative as notificações nele.");
   const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({action:"test",endpoint:sub.endpoint})});
   const data=await r.json();
   if(r.ok&&data.result==="accepted"){setNotice("Teste aceito pelo servidor de notificações. Confira se o aviso apareceu no celular; a aceitação não confirma a entrega.");return;}
   if(data.result==="expired"){setStatus(s=>s?{...s,active:false,until:null}:s);await sub.unsubscribe().catch(()=>false);throw Error("Inscrição expirada. Ative novamente neste aparelho.");}
   if(data.result==="rate_limited")throw Error("Aguarde um minuto entre testes.");
   if(data.result==="inactive")throw Error("A inscrição não pertence a este aparelho ou expirou. Ative novamente.");
   throw Error("O servidor não confirmou o teste. Verifique a conexão e tente novamente.");
  }catch(e){setNotice(e instanceof Error?e.message:"Falha no teste.");}
  finally{setBusy(false);}
 }
 async function disable(){
  if(busy)return;setBusy(true);setNotice("");
  try{
   const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({action:"disable"})});
   if(!r.ok)throw Error("Revogação não confirmada. A autorização expira automaticamente.");
   if("serviceWorker" in navigator){const worker=await navigator.serviceWorker.getRegistration("/");const sub=await worker?.pushManager.getSubscription();if(sub)await sub.unsubscribe();}
   setStatus(s=>s?{...s,active:false,until:null}:s);setConsent(false);setNotice("Notificações em segundo plano desativadas.");
  }catch(e){setNotice(e instanceof Error?e.message:"Falha ao desativar.");}
  finally{setBusy(false);}
 }
 if(!status?.enabled){const reasons:Record<string,string>={admin_required:"Entre com um administrador autorizado.",company_not_enabled:"Notificações ainda não habilitadas para esta empresa.",server_unavailable:"Servidor de notificações indisponível ou configuração inválida.",operator_not_enabled:"O login desta sessão não está autorizado para o piloto."};return <section><small>{notice||(status?reasons[status.reason||""]||"Notificações indisponíveis.":"Consultando servidor de notificações…")}</small><button type="button" onClick={()=>setRefresh(n=>n+1)}>Consultar novamente</button></section>;}
 return <section aria-label="Notificações no celular">
  <strong>Notificações no celular</strong>
  <small>No Android, abra o endereço no Chrome e permita notificações do site. WhatsApp e, opcionalmente, e-mail. Escolha se deseja mostrar prévias no aparelho. Piloto: um dispositivo por empresa, autorização de até uma hora.</small>
  {status.active&&status.until&&<p>Inscrição do operador até {new Date(status.until).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}.</p>}
  <label><input type="checkbox" checked={mail} disabled={busy} onChange={e=>{setMail(e.target.checked);setConsent(false);}}/> Incluir caixas de e-mail conectadas</label>
  <label><input type="checkbox" checked={details} disabled={busy} onChange={e=>{setDetails(e.target.checked);setConsent(false);}}/> Mostrar remetente, prévia do WhatsApp e assunto do e-mail (inclusive na tela bloqueada, conforme configuração do celular)</label>
  <small>Desmarque para receber somente o canal. A alteração entra em vigor após ativar ou renovar neste aparelho.</small>
  <label><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/> Autorizo consultas em segundo plano durante a sessão, inclusive o uso temporário das credenciais cifradas das caixas selecionadas.</label>
  <button type="button" disabled={busy||!consent} onClick={()=>void activate()}>{status.active?"Renovar / ativar neste aparelho":"Ativar notificações"}</button>
  {status.active&&<button type="button" disabled={busy} onClick={()=>void sendTest()}>Enviar notificação de teste</button>}
  {status.active&&<button type="button" disabled={busy} onClick={()=>void disable()}>Desativar</button>}
  {notice&&<p role="status">{notice}</p>}
 </section>;
}
