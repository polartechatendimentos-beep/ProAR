"use client";
import {useEffect,useState} from "react";
import {pushReadiness,pushRevokeConfirmed,readPushResponse,type PushDeviceObservation} from "@/lib/chatdesk-push-client";
type Status={enabled:boolean;publicKey?:string;active?:boolean;until?:number|null;showDetails?:boolean;reason?:string;mailboxes?:number;deviceKey?:string|null};
const endpoint="/api/atendimento/webmail/push";
function decodeKey(key:string){const value=key.replace(/-/g,"+").replace(/_/g,"/");return Uint8Array.from(atob(value+"=".repeat((4-value.length%4)%4)),c=>c.charCodeAt(0));}
async function withDeadline<T>(task:Promise<T>,message:string,ms=12000):Promise<T>{let timer:ReturnType<typeof setTimeout>|undefined;try{return await Promise.race([task,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),ms);})]);}finally{if(timer)clearTimeout(timer);}}
async function localDeviceKey(endpoint:string){const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(endpoint));return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");}
const uncheckedDevice:PushDeviceObservation={permission:"default",subscription:"unverified"};
async function observeDevice():Promise<PushDeviceObservation>{
 if(!("Notification" in window)||!("serviceWorker" in navigator)||!("PushManager" in window))return {permission:"unsupported",subscription:"none"};
 const permission=Notification.permission;
 if(permission!=="granted")return {permission,subscription:"none"};
 try{
  const worker=await withDeadline(navigator.serviceWorker.getRegistration("/"),"",3000);
  const sub=await withDeadline(worker?.pushManager.getSubscription()??Promise.resolve(null),"",3000);
  return sub?{permission,subscription:"found",key:await withDeadline(localDeviceKey(sub.endpoint),"",3000)}:{permission,subscription:"none"};
 }catch{return {permission,subscription:"unverified"};}
}
const guidance={
 unsupported:"Este navegador não oferece Web Push. Use um navegador compatível; no iPhone, confira o app na tela inicial.",
 permission_denied:"O navegador bloqueou as notificações. Libere a permissão nas configurações do site.",
 permission_pending:"O navegador ainda não autorizou notificações neste aparelho.",
 unverified:"Não foi possível conferir a inscrição neste aparelho. Use Conferir gravação.",
 not_registered:"Ainda não há inscrição ativa. Confirme as opções e salve.",
 expired:"A autorização venceu. Renove para voltar a receber avisos.",
 subscription_missing:"O servidor tem uma inscrição ativa, mas este navegador não tem inscrição local. Ative aqui apenas se quiser substituir a anterior.",
 other_device:"A inscrição do servidor não corresponde à deste navegador. Ativar aqui substituirá a anterior.",
 ready:"Ativo neste aparelho.",
};
export function InboxPushSettings({companyId}:{companyId:string}){
 const [status,setStatus]=useState<Status|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[mail,setMail]=useState(false),[consent,setConsent]=useState(false),[details,setDetails]=useState(false),[refresh,setRefresh]=useState(0),[device,setDevice]=useState<PushDeviceObservation>(uncheckedDevice),[observedAt,setObservedAt]=useState(0),[failure,setFailure]=useState(""),[stage,setStage]=useState(""),[checking,setChecking]=useState(true),[needsCheck,setNeedsCheck]=useState(false);
 const locked=busy||checking;
 const readiness=pushReadiness(status??{},device,observedAt);
 const activeHere=readiness==="ready";
 useEffect(()=>{
  const controller=new AbortController();
  setChecking(true);
  readPushResponse(endpoint,{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal},12000).then(async({response,data:d}:{response:Response;data:Status})=>{
    if(!response.ok||typeof d?.enabled!=="boolean")throw Error();
    if(!controller.signal.aborted){setStatus(d);setDetails(d.showDetails===true);setMail(Boolean(d.mailboxes));setNotice("");setFailure("");setNeedsCheck(false);setConsent(false);}
  }).catch(()=>{if(!controller.signal.aborted){setNotice("Não foi possível conferir a inscrição. Tente consultar novamente.");setNeedsCheck(true);}}).finally(()=>{if(!controller.signal.aborted)setChecking(false);});
  return ()=>controller.abort();
 },[companyId,refresh]);
 useEffect(()=>{
  let disposed=false,sequence=0;
  function inspect(){
   const id=++sequence;
   setObservedAt(Date.now());
   void observeDevice().then(next=>{if(!disposed&&id===sequence)setDevice(next);});
  }
  inspect();
  const visible=()=>{if(document.visibilityState==="visible")inspect();};
  window.addEventListener("focus",inspect);
  document.addEventListener("visibilitychange",visible);
  const expiry=status?.until&&status.until>Date.now()?setTimeout(inspect,status.until-Date.now()+20):undefined;
  return ()=>{
   disposed=true;clearTimeout(expiry);
   window.removeEventListener("focus",inspect);
   document.removeEventListener("visibilitychange",visible);
  };
 },[companyId,refresh,status?.until]);
 async function activate(includeMail=mail){
  if(locked||needsCheck||!status?.publicKey||!consent)return;
  if(!("Notification" in window)||!("serviceWorker" in navigator)||!("PushManager" in window)){setNotice("Este navegador não oferece Web Push. Use o ProAR instalado em um navegador compatível.");return;}
  setBusy(true);setNotice("");setFailure("");setStage("Solicitando permissão…");
  try{
   const permission=await withDeadline(Notification.requestPermission(),"O navegador não confirmou a permissão. Confira as configurações.",30000);
   if(permission!=="granted")throw Error("Permissão de notificações não concedida. Confira as configurações do navegador.");
   setStage("Preparando navegador…");
   await withDeadline(navigator.serviceWorker.register("/sw.js",{scope:"/"}),"Não foi possível iniciar o serviço de notificações. Abra no Chrome.");
   const worker=await withDeadline(navigator.serviceWorker.ready,"O navegador não ativou o serviço de notificações. Abra no Chrome e atualize a página.");
   const key=decodeKey(status.publicKey);
   let sub=await withDeadline(worker.pushManager.getSubscription(),"O navegador não respondeu ao conferir a inscrição.");
   if(sub){const current=sub.options.applicationServerKey;if(!current||new Uint8Array(current).join(",")!==key.join(","))throw Error("Existe outra inscrição neste navegador. Desative-a nas configurações do site antes de continuar.");}
   else sub=await withDeadline(worker.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key}),"O navegador não confirmou a inscrição. Abra no Chrome e verifique as permissões.");
   const fingerprint=await localDeviceKey(sub.endpoint);
   setStage("Confirmando notificações…");
   const unconfirmed="Não deu para confirmar o salvamento. Toque em Conferir gravação antes de tentar de novo.";
   const result=await readPushResponse(endpoint,{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({action:"enable",registrationId:crypto.randomUUID(),endpoint:sub.endpoint,keys:sub.toJSON().keys,includeMail,showDetails:details,consent:true})},30000).catch(()=>{setNeedsCheck(true);throw Error(unconfirmed);});
   const {response,data}=result;
   if(response.status>=500||data?.code==="save_failed"||data?.code==="save_unconfirmed"){setNeedsCheck(true);throw Error(unconfirmed);}
   if(!response.ok){setFailure(data?.code||"");throw Error(data?.error||"Não foi possível ativar as notificações.");}
   if(data?.active!==true||data.deviceKey!==fingerprint){setNeedsCheck(true);throw Error(unconfirmed);}
   setDevice({permission:"granted",subscription:"found",key:fingerprint});setObservedAt(Date.now());setStatus({...status,...data});setMail(Boolean(data.mailboxes));setDetails(data.showDetails===true);setConsent(false);setNotice("Salvo com sucesso neste aparelho. Envie uma notificação de teste para conferir a entrega.");
  }catch(e){setNotice(e instanceof Error?e.message:"Não foi possível ativar notificações.");}
  finally{setBusy(false);setStage("");}
 }
 async function sendTest(){
  if(locked||needsCheck||!activeHere)return;setBusy(true);setNotice("");
  try{
   if(!("serviceWorker" in navigator)||!("Notification" in window)||Notification.permission!=="granted")throw Error("Autorize as notificações deste navegador primeiro.");
   const worker=await withDeadline(navigator.serviceWorker.getRegistration("/"),"Não foi possível conferir este aparelho.",3000);
   const sub=await withDeadline(worker?.pushManager.getSubscription()??Promise.resolve(null),"Não foi possível conferir a inscrição.",3000);
   if(!sub)throw Error("Este aparelho não possui inscrição. Ative as notificações nele.");
   if(pushReadiness(status??{},device,Date.now())!=="ready")throw Error("A autorização venceu. Confira a inscrição antes de testar.");
   const {response:r,data}=await readPushResponse(endpoint,{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({action:"test",endpoint:sub.endpoint})},12000);
   if(r.ok&&data.result==="accepted"){setNotice("Teste aceito pelo servidor de notificações. Confira se o aviso apareceu no celular; a aceitação não confirma a entrega.");return;}
   if(data.result==="expired"){setStatus(s=>s?{...s,active:false,until:null}:s);await sub.unsubscribe().catch(()=>false);throw Error("Inscrição expirada. Ative novamente neste aparelho.");}
   if(data.result==="rate_limited")throw Error("Aguarde um minuto entre testes.");
   if(data.result==="inactive")throw Error("A inscrição não pertence a este aparelho ou expirou. Ative novamente.");
   throw Error("O servidor não confirmou o teste. Verifique a conexão e tente novamente.");
  }catch(e){setNotice(e instanceof Error?e.message:"Falha no teste.");}
  finally{setBusy(false);}
 }
 async function disable(){
  if(locked||needsCheck)return;setBusy(true);setNotice("");
  try{
   const unconfirmed="Não foi possível confirmar a revogação. Use Conferir gravação antes de tentar novamente.";
   const {response,data}=await readPushResponse(endpoint,{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({action:"disable"})},12000).catch(()=>{setNeedsCheck(true);throw Error(unconfirmed);});
   if(!pushRevokeConfirmed(response,data)){setNeedsCheck(true);throw Error(unconfirmed);}
   setStatus(s=>s?{...s,active:false,until:null,deviceKey:null,mailboxes:0}:s);
   setConsent(false);
   setNotice("Notificações em segundo plano desativadas no ProAR.");
   if(activeHere){
    try{
     const worker=await withDeadline(navigator.serviceWorker.getRegistration("/"),"",3000);
     const sub=await withDeadline(worker?.pushManager.getSubscription()??Promise.resolve(null),"",3000);
     // Only clean up the local endpoint that matched the revoked registration.
     if(sub&&await withDeadline(localDeviceKey(sub.endpoint),"",3000)===device.key){
      await withDeadline(sub.unsubscribe(),"",3000);
     }
    }catch{/* ProAR already confirmed revocation; local cleanup is best effort. */}
   }
  }catch(e){setNotice(e instanceof Error?e.message:"Falha ao desativar.");}
  finally{setBusy(false);}
 }
 if(!status?.enabled){const reasons:Record<string,string>={admin_required:"Entre com um administrador autorizado.",company_not_enabled:"Notificações ainda não habilitadas para esta empresa.",server_unavailable:"Servidor de notificações indisponível ou configuração inválida.",operator_not_enabled:"O login desta sessão não está autorizado para o piloto."};return <section><small>{notice||(status?reasons[status.reason||""]||"Notificações indisponíveis.":"Consultando servidor de notificações…")}</small><button type="button" disabled={checking} onClick={()=>{setChecking(true);setRefresh(n=>n+1);}}>Consultar novamente</button></section>;}
 return <section aria-label="Notificações no celular">
  <strong>Notificações no celular</strong>
  <small>No Android, abra o endereço no Chrome e permita notificações do site. WhatsApp e, opcionalmente, e-mail. Escolha se deseja mostrar prévias no aparelho. Piloto: um dispositivo por empresa, autorização de até uma hora.</small>
  {needsCheck?<p role="status">Estado atual não confirmado.</p>:<p role="status">
   <strong>{guidance[readiness]}</strong> {activeHere&&status.until?<>Salvo até {new Date(status.until).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}. WhatsApp{status.mailboxes?" e "+status.mailboxes+" caixa(s) de e-mail":""}. A inscrição não confirma a entrega do aviso.</>:null}
  </p>}
  <label><input type="checkbox" checked={mail} disabled={locked||needsCheck} onChange={e=>{setMail(e.target.checked);setConsent(false);}}/> Incluir caixas de e-mail conectadas</label>
  <label><input type="checkbox" checked={details} disabled={locked||needsCheck} onChange={e=>{setDetails(e.target.checked);setConsent(false);}}/> Mostrar remetente, prévia do WhatsApp e assunto do e-mail (inclusive na tela bloqueada, conforme configuração do celular)</label>
  <small>Desmarque para receber somente o canal. A alteração entra em vigor após ativar ou renovar neste aparelho.</small>
  <label><input type="checkbox" checked={consent} disabled={locked||needsCheck} onChange={e=>setConsent(e.target.checked)}/> Autorizo consultas em segundo plano durante a sessão, inclusive o uso temporário das credenciais cifradas das caixas selecionadas.</label>
  <button type="button" disabled={locked||needsCheck||!consent} onClick={()=>void activate()}>{stage|| (activeHere?"Salvar alterações / renovar":"Salvar e ativar notificações")}</button>
  {(failure==="mail_not_connected"||failure==="mail_unavailable")&&consent&&<button type="button" disabled={locked||needsCheck} onClick={()=>void activate(false)}>Salvar somente WhatsApp</button>}
  {activeHere&&<button type="button" disabled={locked||needsCheck} onClick={()=>void sendTest()}>Enviar notificação de teste</button>}
  <button type="button" disabled={locked} onClick={()=>{setChecking(true);setRefresh(n=>n+1);}}>{checking?"Conferindo…":"Conferir gravação"}</button>
  {status.active&&<button type="button" disabled={locked||needsCheck} onClick={()=>void disable()}>Desativar</button>}
  {notice&&<p role="status">{notice}</p>}
 </section>;
}
