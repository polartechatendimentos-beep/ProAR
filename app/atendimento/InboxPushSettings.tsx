"use client";
import {useEffect,useState} from "react";
import type {PushHealth} from "@/lib/inbox-push-health";
import {PUSH_DEVICE_LABELS,pushDeviceLabel,type PushDeviceLabel} from "@/lib/inbox-push-devices";
import {PUSH_AGENDA_CATEGORIES,type PushPreferences} from "@/lib/inbox-push-preferences";
import {readPushResponse} from "@/lib/chatdesk-push-client";
type AgendaCategory=PushPreferences["agendaCategories"][number];
const agendaLabels:Record<AgendaCategory,string>={today:"OS de hoje",upcoming:"Próximos horários",overdue:"OS atrasadas"};
type DeviceSummary={includeWhatsApp?:boolean;agendaCategories?:AgendaCategory[];deviceKey:string;leaseVersion:string;until:number;label:PushDeviceLabel;showDetails:boolean;includeAgenda:boolean;mailboxes:number};
type Status={includeWhatsApp?:boolean;agendaCategories?:AgendaCategory[];devices?:DeviceSummary[];deviceLabel?:PushDeviceLabel;enabled:boolean;publicKey?:string;active?:boolean;until?:number|null;showDetails?:boolean;includeAgenda?:boolean;reason?:string;mailboxes?:number;deviceKey?:string|null;activeDevices?:number;deviceLimit?:number;durationHours?:1|4|8;health?:PushHealth};
const endpoint="/api/atendimento/webmail/push";
function decodeKey(key:string){const value=key.replace(/-/g,"+").replace(/_/g,"/");return Uint8Array.from(atob(value+"=".repeat((4-value.length%4)%4)),c=>c.charCodeAt(0));}
async function withDeadline<T>(task:Promise<T>,message:string,ms=12000):Promise<T>{let timer:ReturnType<typeof setTimeout>|undefined;try{return await Promise.race([task,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),ms);})]);}finally{if(timer)clearTimeout(timer);}}
async function localDeviceKey(endpoint:string){const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(endpoint));return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");}
export function InboxPushSettings({companyId}:{companyId:string}){
 const [browserPermission,setBrowserPermission]=useState<NotificationPermission|"unsupported"|"unknown">("unknown"),[pushSupport,setPushSupport]=useState<boolean|null>(null);
 const [status,setStatus]=useState<Status|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[mail,setMail]=useState(false),[agenda,setAgenda]=useState(false),[duration,setDuration]=useState<1|4|8>(1),[now,setNow]=useState(()=>Date.now()),[consent,setConsent]=useState(false),[details,setDetails]=useState(false),[refresh,setRefresh]=useState(0),[localKey,setLocalKey]=useState(""),[failure,setFailure]=useState(""),[stage,setStage]=useState(""),[checking,setChecking]=useState(true),[needsCheck,setNeedsCheck]=useState(false);
 const [label,setLabel]=useState<PushDeviceLabel>("Outro"),[revoking,setRevoking]=useState<DeviceSummary|null>(null);
 const [whatsapp,setWhatsapp]=useState(true),[categories,setCategories]=useState<AgendaCategory[]>([...PUSH_AGENDA_CATEGORIES]);
 const locked=busy||checking;
 const validChannels=(includeMail:boolean)=>(whatsapp||includeMail||agenda&&categories.length>0)&&(!agenda||categories.length>0);
 const categoryText=(values:AgendaCategory[]|undefined)=> (values??[...PUSH_AGENDA_CATEGORIES]).map(value=>agendaLabels[value]).join(", ");
 const formatMoment=(value?:number)=>typeof value==="number"&&Number.isFinite(value)&&value>0?new Date(value).toLocaleString("pt-BR"):"Ainda não registrado";
 const checkLabels={ok:"Consulta concluída",partial:"Consulta parcial: algum canal indisponível",failed:"Falha na consulta"} as const;
 const deliveryLabels={pending:"Envio iniciado; confirmação pendente",accepted:"Aceito pelo provedor (não comprova exibição)",partial_or_failed:"Entrega parcial ou falha no provedor",failed:"Falha no envio",expired:"Inscrição expirada"} as const;
 const channelLabels={whatsapp:"WhatsApp",email:"E-mail",agenda:"Agenda / OS",test:"Teste"} as const;
 const activeHere=Boolean(status?.active&&status.deviceKey&&status.deviceKey===localKey&&status.until&&status.until>now);
 useEffect(()=>{const tick=()=>setNow(Date.now());const timer=window.setInterval(tick,15_000);window.addEventListener("focus",tick);return()=>{window.clearInterval(timer);window.removeEventListener("focus",tick);};},[]);
 useEffect(()=>{
  const controller=new AbortController();
  setChecking(true);
  setBrowserPermission("Notification" in window?Notification.permission:"unsupported");setPushSupport("serviceWorker" in navigator&&"PushManager" in window);
  (async()=>{
    let key="";
    try{if("serviceWorker" in navigator&&"PushManager" in window){const worker=await withDeadline(navigator.serviceWorker.getRegistration("/"),"",3000);const sub=await withDeadline(worker?.pushManager.getSubscription()??Promise.resolve(null),"",3000);if(sub)key=await localDeviceKey(sub.endpoint);}}catch{}
    const {response,data:d}: {response:Response;data:Status}=await readPushResponse(endpoint+"?deviceKey="+encodeURIComponent(key||"none"),{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal},12000);
    if(!response.ok||typeof d?.enabled!=="boolean")throw Error();
    if(!controller.signal.aborted){setLocalKey(key);setStatus(d);setLabel(pushDeviceLabel(d.deviceLabel));setRevoking(null);setDetails(d.showDetails===true);setMail(Boolean(d.mailboxes));setWhatsapp(d.includeWhatsApp!==false);setAgenda(d.includeAgenda===true);setCategories(d.includeAgenda?d.agendaCategories??[...PUSH_AGENDA_CATEGORIES]:[...PUSH_AGENDA_CATEGORIES]);setDuration(d.durationHours===4||d.durationHours===8?d.durationHours:1);setNow(Date.now());setNotice("");setFailure("");setNeedsCheck(false);setConsent(false);}
  })().catch(()=>{if(!controller.signal.aborted){setNotice("Não foi possível conferir a inscrição. Tente consultar novamente.");setNeedsCheck(true);}}).finally(()=>{if(!controller.signal.aborted)setChecking(false);});
  return ()=>controller.abort();
 },[companyId,refresh]);
 async function activate(includeMail=mail){
  if(locked||needsCheck||!status?.publicKey||!consent||!validChannels(includeMail))return;
  if(!("Notification" in window)||!("serviceWorker" in navigator)||!("PushManager" in window)){setNotice("Este navegador não oferece Web Push. Use o ProAR instalado em um navegador compatível.");return;}
  setBusy(true);setNotice("");setFailure("");setStage("Solicitando permissão…");
  try{
   const permission=await withDeadline(Notification.requestPermission(),"O navegador não confirmou a permissão. Confira as configurações.",30000);
   setBrowserPermission(permission);if(permission!=="granted")throw Error("Permissão de notificações não concedida. Confira as configurações do navegador.");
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
   const result=await readPushResponse(endpoint,{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({action:"enable",registrationId:crypto.randomUUID(),endpoint:sub.endpoint,keys:sub.toJSON().keys,includeMail,includeWhatsApp:whatsapp,includeAgenda:agenda,agendaCategories:agenda?categories:[],deviceLabel:label,durationHours:duration,showDetails:details,consent:true})},30000).catch(()=>{setNeedsCheck(true);throw Error(unconfirmed);});
   const {response,data}=result;
   if(response.status>=500||data?.code==="save_failed"||data?.code==="save_unconfirmed"){setNeedsCheck(true);throw Error(unconfirmed);}
   if(!response.ok){setFailure(data?.code||"");throw Error(data?.error||"Não foi possível ativar as notificações.");}
   if(data?.active!==true||data.deviceKey!==fingerprint){setNeedsCheck(true);throw Error(unconfirmed);}
   setLocalKey(fingerprint);setStatus({...status,...data});setLabel(pushDeviceLabel(data.deviceLabel));setMail(Boolean(data.mailboxes));setDetails(data.showDetails===true);setWhatsapp(data.includeWhatsApp!==false);setAgenda(data.includeAgenda===true);setCategories(data.includeAgenda?data.agendaCategories??[...PUSH_AGENDA_CATEGORIES]:[...PUSH_AGENDA_CATEGORIES]);setDuration(data.durationHours===4||data.durationHours===8?data.durationHours:1);setNow(Date.now());setConsent(false);setNotice("Salvo com sucesso neste aparelho. Envie uma notificação de teste para conferir a entrega.");
  }catch(e){setNotice(e instanceof Error?e.message:"Não foi possível ativar notificações.");}
  finally{setBusy(false);setStage("");}
 }
 async function sendTest(){
  if(locked||needsCheck||!activeHere)return;setBusy(true);setNotice("");
  try{
   if(!("serviceWorker" in navigator)||!("Notification" in window)||Notification.permission!=="granted")throw Error("Autorize as notificações deste navegador primeiro.");
   const worker=await navigator.serviceWorker.getRegistration("/");
   const sub=await worker?.pushManager.getSubscription();
   if(!sub)throw Error("Este aparelho não possui inscrição. Ative as notificações nele.");
   const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({action:"test",endpoint:sub.endpoint})});
   const data=await r.json();
   if(r.ok&&data.result==="accepted"){setNotice("Teste aceito pelo servidor de notificações. Confira se o aviso apareceu neste aparelho; a aceitação não confirma a entrega.");return;}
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
   if(!("serviceWorker" in navigator))throw Error("Este aparelho não tem uma inscrição local.");
   const worker=await navigator.serviceWorker.getRegistration("/"),sub=await worker?.pushManager.getSubscription();
   if(!sub)throw Error("Inscrição local não encontrada. Desative no aparelho que a realizou ou aguarde expirar.");
   const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({action:"disable",endpoint:sub.endpoint})});
   const data=await r.json();if(!r.ok||data.active!==false)throw Error("Revogação não confirmada. A autorização expira automaticamente.");
   await sub.unsubscribe().catch(()=>false);
   setStatus(s=>s?{...s,...data,active:false,until:null,deviceKey:null,mailboxes:0,includeAgenda:false}:s);setLocalKey("");setConsent(false);setNotice("Notificações em segundo plano desativadas.");
  }catch(e){setNotice(e instanceof Error?e.message:"Falha ao desativar.");}
  finally{setBusy(false);}
 }
 async function revokeOther(device:DeviceSummary){
  if(locked||needsCheck||device.deviceKey===localKey||revoking?.deviceKey!==device.deviceKey||revoking.leaseVersion!==device.leaseVersion)return;
  setBusy(true);setNotice("");
  try{
   const {response,data}=await readPushResponse(endpoint,{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({action:"revoke_device",deviceKey:device.deviceKey,leaseVersion:device.leaseVersion})},12000);
   if(!response.ok||data?.revoked!==true){setNeedsCheck(true);throw Error(data?.error||"Revogação não confirmada. Confira a gravação antes de tentar novamente.");}
   setStatus(current=>current?{...current,devices:current.devices?.filter(item=>item.deviceKey!==device.deviceKey),activeDevices:Math.max(0,(current.activeDevices??1)-1)}:current);
   setNotice("Notificações desativadas para o aparelho selecionado. Mensagens e OS foram preservadas.");
  }catch(error){setNeedsCheck(true);setNotice(error instanceof Error?error.message:"Revogação não confirmada. Confira a gravação.");}
  finally{setRevoking(null);setBusy(false);}
 }
 if(!status?.enabled){const reasons:Record<string,string>={admin_required:"Entre com um administrador autorizado.",company_not_enabled:"Notificações ainda não habilitadas para esta empresa.",server_unavailable:"Servidor de notificações indisponível ou configuração inválida.",operator_not_enabled:"O login desta sessão não está autorizado para o piloto."};return <section><small>{notice||(status?reasons[status.reason||""]||"Notificações indisponíveis.":"Consultando servidor de notificações…")}</small><small>Permissão do navegador: {browserPermission==="granted"?"concedida":browserPermission==="denied"?"bloqueada":browserPermission==="default"?"não concedida":browserPermission==="unsupported"?"incompatível":"a verificar"}. Web Push: {pushSupport===null?"a verificar":pushSupport?"compatível":"indisponível"}.</small><button type="button" disabled={checking} onClick={()=>{setChecking(true);setRefresh(n=>n+1);}}>Consultar novamente</button></section>;}
 return <section aria-label="Notificações nos aparelhos">
  <strong>Notificações nos aparelhos</strong><div role="status" style={{display:"grid",gap:3}}><small>Navegador: {browserPermission==="granted"?"Permissão concedida":browserPermission==="denied"?"Permissão bloqueada":browserPermission==="default"?"Permissão ainda não concedida":browserPermission==="unsupported"?"Não compatível":"Verificando…"}</small><small>Web Push: {pushSupport===null?"Verificando…":pushSupport?"Compatível":"Indisponível"}</small><small>Inscrição local: {checking?"Verificando…":localKey?"Encontrada":"Não encontrada"}</small><small>Vínculo no servidor: {needsCheck?"Não confirmado":activeHere?"Este aparelho ativo":"Este aparelho não ativo"}</small></div>
  <small>No Android, abra o endereço no Chrome e permita notificações do site. Escolha WhatsApp, e-mail ou lembretes de OS por aparelho. Receba mesmo com o ProAR fechado, quando o navegador permitir. Piloto: até dois aparelhos por empresa (celular e computador), autorização independente de 1, 4 ou 8 horas, limitada à sessão. Ative em cada aparelho.</small>
  {activeHere&&<details><summary><b>Diagnóstico deste aparelho</b></summary><div role="status" style={{display:"grid",gap:4}}><small>Última consulta: {formatMoment(status.health?.checkedAt)} {status.health?.check?"• "+checkLabels[status.health.check]:""}</small>{status.health?.checkedAt&&now-status.health.checkedAt>10*60_000&&<small>Não há consulta recente confirmada. Confira a conexão e atualize o diagnóstico.</small>}<small>Último envio: {formatMoment(status.health?.attemptAt)} {status.health?.result?"• "+deliveryLabels[status.health.result]:""}</small>{Boolean(status.health?.channels?.length)&&<small>Canais: {status.health!.channels!.map(channel=>channelLabels[channel]).join(", ")}</small>}<small>Para provar a entrega no aparelho, faça o teste e confira a notificação na tela.</small></div></details>}
  {needsCheck?<p role="status">Estado atual não confirmado.</p>:activeHere&&status.until?<p role="status"><strong>Ativo neste aparelho.</strong> Salvo até {new Date(status.until).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}. {[status.includeWhatsApp!==false?"WhatsApp":"",status.mailboxes?status.mailboxes+" caixa(s) de e-mail":"",status.includeAgenda?categoryText(status.agendaCategories):""].filter(Boolean).join(" · ")}.</p>:<p role="status">{(status.activeDevices||0)>0?"Já existe aparelho ativo. A ativação aqui não o substitui.":"Ainda não há inscrição ativa. Confirme as opções e salve."}</p>}
  <label>Identificar este aparelho<select value={label} disabled={locked||needsCheck} onChange={event=>{setLabel(pushDeviceLabel(event.target.value));setConsent(false);}}>{PUSH_DEVICE_LABELS.map(item=><option key={item}>{item}</option>)}</select></label>
  <label>Período das notificações neste aparelho<select value={duration} disabled={locked||needsCheck} onChange={event=>{const value=Number(event.target.value);if(value===1||value===4||value===8){setDuration(value);setConsent(false);}}}><option value={1}>1 hora</option><option value={4}>4 horas</option><option value={8}>8 horas (expediente)</option></select></label>
  <small>Não ultrapassa o vencimento do login. Não há renovação automática; após o prazo, reative se necessário.</small>
  {status.active&&status.until&&status.until<=now&&<p role="status">A autorização deste aparelho venceu. Ative novamente.</p>}
  <small>Seus aparelhos ativos: {status.activeDevices??0}/{status.deviceLimit??2}. Sair da conta revoga todos os seus aparelhos por segurança.</small>
  {!!status.devices?.length&&<details><summary><b>Gerenciar aparelhos ativos</b></summary><div style={{display:"grid",gap:8}}>{status.devices.map(device=><article key={device.deviceKey} style={{border:"1px solid var(--line,#53758d)",borderRadius:8,padding:8,display:"grid",gap:4}}><strong>{device.label}{device.deviceKey===localKey?" · Este aparelho":""}</strong><small>Até {formatMoment(device.until)} · {[device.includeWhatsApp!==false?"WhatsApp":"",device.mailboxes?"E-mail":"",device.includeAgenda?categoryText(device.agendaCategories):""].filter(Boolean).join(" · ")}</small><small>{device.showDetails?"Prévia de mensagens habilitada":"Somente canal, sem prévia"}</small>{device.deviceKey!==localKey&&(revoking?.deviceKey===device.deviceKey&&revoking.leaseVersion===device.leaseVersion?<><small>Desativar notificações apenas deste aparelho?</small><button type="button" disabled={locked||needsCheck} onClick={()=>void revokeOther(device)}>Confirmar desativação</button><button type="button" disabled={locked} onClick={()=>setRevoking(null)}>Cancelar</button></>:<button type="button" disabled={locked||needsCheck} onClick={()=>setRevoking(device)}>Desativar outro aparelho</button>)}</article>)}</div></details>}
  <label><input type="checkbox" checked={whatsapp} disabled={locked||needsCheck} onChange={e=>{setWhatsapp(e.target.checked);setConsent(false);}}/> Receber mensagens do WhatsApp</label>
  <label><input type="checkbox" checked={mail} disabled={locked||needsCheck} onChange={e=>{setMail(e.target.checked);setConsent(false);}}/> Incluir caixas de e-mail conectadas</label>
  <label><input type="checkbox" checked={agenda} disabled={locked||needsCheck} onChange={e=>{setAgenda(e.target.checked);setConsent(false);}}/> Receber avisos de agenda e OS</label>
  {agenda&&<fieldset style={{border:"1px solid var(--line,#53758d)",borderRadius:8,padding:8,display:"grid",gap:4}}><legend>Tipos de aviso</legend>{PUSH_AGENDA_CATEGORIES.map(category=><label key={category}><input type="checkbox" checked={categories.includes(category)} disabled={locked||needsCheck} onChange={e=>{setCategories(current=>e.target.checked?PUSH_AGENDA_CATEGORIES.filter(value=>value===category||current.includes(value)):current.filter(value=>value!==category));setConsent(false);}}/>{agendaLabels[category]}</label>)}</fieldset>}
  {!validChannels(mail)&&<small role="status">Selecione pelo menos um canal e, ao habilitar a agenda, selecione uma categoria.</small>}
  <small>Agenda: consulta em segundo plano a cada cinco minutos, sem nomes de clientes na notificação.</small>
  <label><input type="checkbox" checked={details} disabled={locked||needsCheck} onChange={e=>{setDetails(e.target.checked);setConsent(false);}}/> Mostrar remetente, prévia do WhatsApp e assunto do e-mail (inclusive na tela bloqueada, conforme configuração do celular)</label>
  <small>Desmarque para receber somente o canal. A alteração entra em vigor após ativar ou renovar neste aparelho.</small>
  <label><input type="checkbox" checked={consent} disabled={locked||needsCheck} onChange={e=>setConsent(e.target.checked)}/> Autorizo consultas em segundo plano pelo período selecionado, limitado à sessão, inclusive o uso temporário das credenciais cifradas das caixas selecionadas e consulta da agenda, se habilitada.</label>
  <button type="button" disabled={locked||needsCheck||!consent||!validChannels(mail)} onClick={()=>void activate()}>{stage|| (activeHere?"Salvar alterações / renovar":"Salvar e ativar notificações")}</button>
  {(failure==="mail_not_connected"||failure==="mail_unavailable")&&consent&&validChannels(false)&&<button type="button" disabled={locked||needsCheck} onClick={()=>void activate(false)}>Salvar sem e-mail</button>}
  {activeHere&&<button type="button" disabled={locked||needsCheck} onClick={()=>void sendTest()}>Enviar notificação de teste</button>}
  <button type="button" disabled={locked} onClick={()=>{setChecking(true);setRefresh(n=>n+1);}}>{checking?"Conferindo…":"Conferir gravação"}</button>
  {activeHere&&<button type="button" disabled={locked||needsCheck} onClick={()=>void disable()}>Desativar neste aparelho</button>}
  {notice&&<p role="status">{notice}</p>}
 </section>;
}
