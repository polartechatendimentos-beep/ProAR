import {createHash} from "node:crypto";
import {requiredSecret} from "@/lib/security-env";
import {ImapFlow} from "imapflow";
import {chatDb,listFullVisibleChats} from "@/lib/chatdesk-store";
import {chatSectors,type ChatActor} from "@/lib/chatdesk-local";
import {latestChatInbound} from "@/lib/chatdesk-next-action";
import {tenantHeaders,resolveTenantDb} from "@/lib/tenant-rest";
import {agendaPushSignals,newAgendaPush} from "@/lib/agenda-push-alerts";
import {databaseFetch} from "@/lib/supabase-rest";
import {commitJsonState} from "@/lib/state-commit";
import {encryptTenantSecret,decryptTenantSecret} from "@/lib/tenant-crypto";
import {readWebmailAccounts} from "@/lib/webmail-accounts";
import {assertActiveWhatsAppCompany} from "@/lib/evolution-tenant";
import {safePushEndpoint,pushKeys,changedInbox,sendInboxPush,validatePushSubscriptionKeys,notificationPayload,previewText,allowedPushOperator,pushTestEligibility,inboxConversationTarget,inboxInboundKey,selectImmediateInbound,type PushInbound,type PushSubscriptionKeys,type InboxPreview,type InboxCursor} from "@/lib/chatdesk-inbox-push";
type Cookie={name:string;value:string};
export type PushLease={companyId:string;actor:string;endpoint:string;started:number;until:number;cookies:Cookie[];cursor:InboxCursor;keys?:PushSubscriptionKeys;showDetails?:boolean;lastTestAt?:number;registrationId?:string;includeAgenda?:boolean;agendaKeys?:string[]};
type Stored={companyId:string;revision:number;encrypted:string|null};
export class InboxPushRegistrationError extends Error {status:number;code:string;constructor(code:string,message:string,status=409){super(message);this.code=code;this.status=status;}}
const deviceKey=(endpoint:string)=>createHash("sha256").update(endpoint).digest("hex");
export const pushCompany=()=>process.env.PROAR_PRIMARY_COMPANY_ID||"polartech-principal";
export function pushOperatorAllowed(actor:string){return allowedPushOperator(actor,process.env.PROAR_INBOX_PUSH_OPERATOR||"",process.env.PROAR_MANAGER_USER?.trim()||"admin");}
export function pushConfig(){
 const actor=process.env.PROAR_INBOX_PUSH_OPERATOR?.trim(),key=process.env.PROAR_INBOX_PUSH_PRIVATE_KEY||"",subject=process.env.PROAR_INBOX_PUSH_SUBJECT||"";
 if(process.env.PROAR_INBOX_PUSH_ENABLED!=="true"||!actor||!key||!/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/.test(subject))return null;
 try{return {actor,key,subject,publicKey:pushKeys(key).publicKey};}catch{return null;}
}
async function read(companyId:string){
 await assertActiveWhatsAppCompany(companyId);
 const db=await chatDb(companyId),headers=tenantHeaders(db.key),id="inbox-push:"+createHash("sha256").update(companyId).digest("hex");
 const r=await databaseFetch(db.url+"/rest/v1/proar_state?select=payload&id=eq."+encodeURIComponent(id)+"&limit=1",{headers,cache:"no-store",signal:AbortSignal.timeout(5000)});
 if(!r.ok)throw Error("Notificações indisponíveis.");
 const rows=await r.json(),previous=(rows[0]?.payload||null) as Stored|null;
 if(previous&&(previous.companyId!==companyId||!Number.isSafeInteger(previous.revision)))throw Error("Registro inconsistente.");
 const lease=previous?.encrypted?JSON.parse(decryptTenantSecret(previous.encrypted)) as PushLease:null;
 if(lease&&(lease.companyId!==companyId||typeof lease.actor!=="string"||!Number.isFinite(lease.until)||!Number.isFinite(lease.started)||!Array.isArray(lease.cookies)||lease.cookies.length>4||!Array.isArray(lease.cursor?.wa)||lease.cursor.wa.length>2000||!lease.cursor.mail||(lease.agendaKeys!==undefined&&(!Array.isArray(lease.agendaKeys)||lease.agendaKeys.length>2000||lease.agendaKeys.some(key=>typeof key!=="string"||!/^[a-f0-9]{64}$/.test(key))))))throw Error("Inscrição inconsistente.");
 return {db,headers,id,previous,lease};
}
async function write(data:Awaited<ReturnType<typeof read>>,lease:PushLease|null){
 const result=await commitJsonState(databaseFetch,data.db.url,data.headers,data.id,data.previous,{companyId:data.previous?.companyId||lease?.companyId||pushCompany(),revision:(data.previous?.revision||0)+1,encrypted:lease?encryptTenantSecret(JSON.stringify(lease)):null});
 if(!result.ok)throw Error("Inscrição alterada. Atualize e tente novamente.");
}
async function snapshot(lease:PushLease,mailOnly=false):Promise<{cursor:InboxCursor;whatsapp?:InboxPreview;email?:InboxPreview;whatsappTarget?:string}>{
 const actor:ChatActor={username:lease.actor,displayName:"",role:"Administrador",sectors:[...chatSectors],writeSectors:[],canWrite:false,admin:true};
 const chats=mailOnly?[]:(await listFullVisibleChats(lease.companyId,actor,0,100)).items;
 const incoming=chats.flatMap(c=>{const m=latestChatInbound(c),at=Date.parse(m?.at||"");return m?.direction==="in"&&m.id&&at>=lease.started&&at<=Date.now()+300000?[{key:inboxInboundKey(c.phone,m.id),at,phone:c.phone,preview:{sender:previewText(c.name||c.phone,80),excerpt:m.mediaKind?({foto:"Foto recebida", "áudio":"Áudio recebido","vídeo":"Vídeo recebido",documento:"Documento recebido"}[m.mediaKind]||"Anexo recebido"):previewText(m.text,160)}}]:[];});
 const wa=incoming.map(m=>m.key),seen=new Set(lease.cursor.wa);
 const newest=incoming.filter(m=>!seen.has(m.key)).sort((a,b)=>b.at-a.at)[0];
 const whatsapp=lease.showDetails?newest?.preview:undefined;
 const whatsappTarget=newest?inboxConversationTarget(lease.companyId,newest.phone,requiredSecret("PROAR_TENANT_MASTER_KEY")):undefined;
 const mailPreviews:{at:number;preview:InboxPreview}[]=[];
 const accounts=readWebmailAccounts(lease.cookies,{company:lease.companyId,actor:lease.actor},decryptTenantSecret);
 const mail:Record<string,string>={};
 await Promise.all([...accounts.values()].map(async ({id,login})=>{
  const client=new ImapFlow({host:"email-ssl.com.br",port:993,secure:true,auth:login,logger:false,connectionTimeout:5000,greetingTimeout:5000,socketTimeout:8000});
  client.on("error",()=>{});
  try{await client.connect();await client.mailboxOpen("INBOX",{readOnly:true});if(client.mailbox){
   const validity=String(client.mailbox.uidValidity),next=Number(client.mailbox.uidNext);mail[id]=validity+":"+next;
   const old=lease.cursor.mail[id]?.match(/^(\d+):(\d+)$/);
   if(lease.showDetails&&old&&old[1]===validity&&Number.isSafeInteger(next)&&next>Number(old[2])){
    const uid=next-1;
    try{const row=await client.fetchOne(String(uid),{envelope:true,uid:true},{uid:true});if(row&&row.uid===uid&&row.envelope){const from=row.envelope.from?.[0];mailPreviews.push({at:Date.parse(String(row.envelope.date||""))||0,preview:{sender:previewText(from?.name||from?.address,80),subject:previewText(row.envelope.subject||"(Sem assunto)",120)}});}}catch{/* channel-only notification if envelope unavailable */}
   }
  }}
  catch{/* Keep previous markers on temporary failure. */}finally{client.close();}
 }));
 return {cursor:{wa,mail},whatsapp,whatsappTarget,email:mailPreviews.sort((a,b)=>b.at-a.at)[0]?.preview};
}
async function snapshotAgenda(companyId:string,now:number){
 const db=await resolveTenantDb(companyId);
 if(!db.url||!db.key)throw Error("Agenda indisponível");
 const id=db.dedicated?"main":companyId;
 const r=await databaseFetch(db.url+"/rest/v1/proar_state?id=eq."+encodeURIComponent(id)+"&select=payload&limit=2",{headers:tenantHeaders(db.key),cache:"no-store",signal:AbortSignal.timeout(5000)});
 if(!r.ok)throw Error("Agenda indisponível");
 const rows=await r.json();
 if(!Array.isArray(rows)||rows.length!==1)throw Error("Agenda não confirmada");
 return agendaPushSignals(rows[0]?.payload,companyId,now);
}
export async function inboxPushStatus(companyId:string,actor:string){
 const data=await read(companyId),l=data.lease;
 const own=l?.actor===actor?l:null,active=Boolean(own&&own.until>Date.now());
 return {active,until:own?.until??null,showDetails:own?.showDetails===true,includeAgenda:own?.includeAgenda===true,mailboxes:own?.cookies.length??0,deviceKey:active&&own?deviceKey(own.endpoint):null};
}
export async function registerInboxPush(companyId:string,actor:string,endpoint:unknown,cookies:Cookie[],includeMail:boolean,sessionUntil:number,subscriptionKeys:unknown,showDetails:boolean,registrationId?:unknown,includeAgenda=false){
 const config=pushConfig();
 if(!config||companyId!==pushCompany()||!pushOperatorAllowed(actor))throw Error("Piloto não configurado para este operador.");
 const data=await read(companyId),now=Date.now();
 if(!Number.isFinite(sessionUntil)||sessionUntil<=now)throw new InboxPushRegistrationError("session_expired","Sessão expirada. Entre novamente no ProAR.",401);
 const accounts=readWebmailAccounts(cookies,{company:companyId,actor},decryptTenantSecret);
 const sealed=includeMail?[...accounts.values()].flatMap(a=>cookies.filter(c=>c.name===a.name).slice(0,1)):[];
 if(includeMail&&!sealed.length)throw new InboxPushRegistrationError("mail_not_connected","Nenhuma caixa de e-mail conectada nesta sessão. Conecte o e-mail ou salve somente WhatsApp.");
 let checkedEndpoint:string,keys:PushSubscriptionKeys;
 try{checkedEndpoint=safePushEndpoint(endpoint);keys=validatePushSubscriptionKeys(subscriptionKeys);}catch{throw new InboxPushRegistrationError("invalid_subscription","Inscrição do navegador inválida. Abra no Chrome e tente ativar novamente.",400);}
 if(registrationId!==undefined&&(typeof registrationId!=="string"||!(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i).test(registrationId)))throw new InboxPushRegistrationError("invalid_registration","Tentativa de ativação inválida. Abra o painel novamente.",400);
 const existing=data.lease;
 if(typeof registrationId==="string"&&existing?.registrationId===registrationId){
  if(existing.actor!==actor||existing.endpoint!==checkedEndpoint||existing.showDetails!==showDetails||Boolean(existing.cookies.length)!==includeMail||Boolean(existing.includeAgenda)!==includeAgenda)throw new InboxPushRegistrationError("save_unconfirmed","A inscrição mudou. Consulte novamente antes de ativar.");
  return {active:existing.until>now,until:existing.until,showDetails:existing.showDetails,includeAgenda:existing.includeAgenda===true,mailboxes:existing.cookies.length,deviceKey:existing.until>now?deviceKey(existing.endpoint):null};
 }
 if(includeAgenda){try{await snapshotAgenda(companyId,now);}catch{throw new InboxPushRegistrationError("agenda_unavailable","Não foi possível confirmar a agenda desta empresa. Confira a conexão antes de ativar lembretes de OS.");}}
 const lease:PushLease={companyId,actor,endpoint:checkedEndpoint,started:now,until:Math.min(now+3600000,sessionUntil),cookies:sealed,cursor:{wa:[],mail:{}},keys,showDetails,includeAgenda,agendaKeys:includeAgenda&&existing?.actor===actor&&existing.endpoint===checkedEndpoint?existing.agendaKeys||[]:[],registrationId:typeof registrationId==="string"?registrationId:undefined};
 // WhatsApp only notifies events at or after the lease start. Do not block consent
 // or lose arrivals during registration by requiring a read of the conversation queue.
 if(includeMail){
  try{lease.cursor.mail=(await snapshot(lease,true)).cursor.mail;}catch{throw new InboxPushRegistrationError("mail_unavailable","Não foi possível conferir o e-mail. Reconecte a caixa ou salve somente WhatsApp.");}
 }
 if(includeMail&&Object.keys(lease.cursor.mail).length!==sealed.length)throw new InboxPushRegistrationError("mail_unavailable","Uma ou mais caixas de e-mail não responderam. Reconecte o e-mail ou salve somente WhatsApp.");
 try{await write(data,lease);}catch{throw new InboxPushRegistrationError("save_failed","A gravação não foi confirmada. Consulte o estado e tente novamente.");}
 let saved:Awaited<ReturnType<typeof inboxPushStatus>>;
 try{saved=await inboxPushStatus(companyId,actor);}catch{throw new InboxPushRegistrationError("save_unconfirmed","Não foi possível conferir a inscrição depois da gravação. Consulte novamente.");}
 if(!saved.active||saved.deviceKey!==deviceKey(checkedEndpoint)||saved.until!==lease.until||saved.mailboxes!==sealed.length||saved.showDetails!==showDetails||saved.includeAgenda!==includeAgenda)throw new InboxPushRegistrationError("save_unconfirmed","A inscrição mudou durante a gravação. Consulte novamente antes de ativar.");
 return saved;
}
export async function revokeInboxPush(companyId:string,actor:string){
 if(companyId!==pushCompany())return;
 const data=await read(companyId);
 if(data.lease?.actor===actor)await write(data,null);
}
export async function runInboxPush(){
 const config=pushConfig();
 if(!config){if(process.env.PROAR_INBOX_PUSH_OPERATOR){const data=await read(pushCompany());if(data.lease)await write(data,null);}return {enabled:false};}
 const data=await read(pushCompany()),lease=data.lease;
 if(!lease)return {enabled:true,active:false};
 if(lease.until<=Date.now()||!pushOperatorAllowed(lease.actor)){await write(data,null);return {enabled:true,active:false};}
 const current=await snapshot(lease),change=changedInbox(lease.cursor,current.cursor);
 let agenda=newAgendaPush(lease.agendaKeys||[],[]),agendaUnavailable=false;
 if(lease.includeAgenda){try{agenda=newAgendaPush(lease.agendaKeys||[],await snapshotAgenda(lease.companyId,Date.now()));}catch{agendaUnavailable=true;}}
 if(!change.changed&&!agenda.changed){if(JSON.stringify(change.cursor)!==JSON.stringify(lease.cursor))await write(data,{...lease,cursor:change.cursor});return {enabled:true,active:true,newMessage:false,agendaUnavailable};}
 // Claim the cursor first to prevent concurrent cron runs from sending the same alert.
 // A failed delivery is not retried blindly; the next new message may wake the device.
 await write(data,{...lease,cursor:change.cursor,agendaKeys:agenda.keys});
 const latest=await read(lease.companyId);
 if(!latest.lease||latest.lease.endpoint!==lease.endpoint||latest.lease.started!==lease.started||latest.lease.until<=Date.now())return {enabled:true,active:false};
 const channels=(["whatsapp","email"] as const).filter(channel=>change[channel]);
 const deliveries=lease.keys?channels.map(channel=>sendInboxPush(lease.endpoint,config.key,config.subject,fetch,{keys:lease.keys!,payload:{...notificationPayload(channel,lease.showDetails===true,current[channel]),...(channel==="whatsapp"&&current.whatsappTarget?{target:current.whatsappTarget}:{})}})):change.changed?[sendInboxPush(lease.endpoint,config.key,config.subject)]:[];
 if(agenda.changed&&lease.keys&&latest.lease.includeAgenda)deliveries.push(sendInboxPush(lease.endpoint,config.key,config.subject,fetch,{keys:lease.keys,payload:{channel:"agenda",counts:agenda.counts}}));
 const results=await Promise.allSettled(deliveries);
 const result=results.some(r=>r.status==="fulfilled"&&r.value==="expired")?"expired":results.every(r=>r.status==="fulfilled"&&r.value==="accepted")?"accepted":"partial_or_failed";
 if(result==="expired"){try{const stale=await read(lease.companyId);if(stale.lease?.started===lease.started&&stale.lease.endpoint===lease.endpoint)await write(stale,null);}catch{}}
 return {enabled:true,active:result!=="expired",newMessage:change.changed,newAgenda:agenda.changed,agendaUnavailable,result};
}

export async function testInboxPush(companyId:string,actor:string,endpoint:unknown){
 const config=pushConfig();
 if(!config||companyId!==pushCompany()||!pushOperatorAllowed(actor))return "inactive" as const;
 const data=await read(companyId),lease=data.lease,now=Date.now();
 const eligibility=pushTestEligibility(lease,actor,endpoint,now);
 if(eligibility!=="ready"||!lease)return eligibility==="rate_limited"?"rate_limited" as const:"inactive" as const;
 if(!lease.keys)return "inactive" as const;
 // Reserve the rate limit before sending, using the existing optimistic revision.
 await write(data,{...lease,lastTestAt:now});
 const latest=await read(companyId);
 if(!latest.lease||latest.lease.actor!==actor||latest.lease.endpoint!==lease.endpoint||latest.lease.started!==lease.started||latest.lease.until<=Date.now())return "inactive" as const;
 try{
  const result=await sendInboxPush(lease.endpoint,config.key,config.subject,fetch,{keys:lease.keys,payload:{channel:"test"}});
  if(result==="expired"){
   try{const stale=await read(companyId);if(stale.lease?.started===lease.started&&stale.lease.endpoint===lease.endpoint&&stale.lease.actor===actor)await write(stale,null);}catch{}
  }
  return result;
 }catch{return "failed" as const;}
}

/** Best effort fast path. The same optimistic cursor is used by the periodic worker. */
export async function notifyInboxInbound(companyId:string,events:PushInbound[]){
 if(companyId!==pushCompany()||!events.length)return "inactive" as const;
 const config=pushConfig();if(!config)return "inactive" as const;
 try{
  const data=await read(companyId),lease=data.lease;
  if(!lease||!lease.keys||!pushOperatorAllowed(lease.actor))return "inactive" as const;
  const candidate=selectImmediateInbound(events,lease);
  if(!candidate)return "ignored" as const;
  const {event,key}=candidate;
  // Prepare all data before claiming. A concurrent cron or webhook may win.
  const payload={...notificationPayload("whatsapp",lease.showDetails===true,{sender:event.name||event.phone,excerpt:event.mediaKind?({foto:"Foto recebida","áudio":"Áudio recebido","vídeo":"Vídeo recebido",documento:"Documento recebido"}[event.mediaKind]||"Anexo recebido"):event.text}),target:inboxConversationTarget(companyId,event.phone,requiredSecret("PROAR_TENANT_MASTER_KEY"))};
  await write(data,{...lease,cursor:{...lease.cursor,wa:[...lease.cursor.wa,key].slice(-2000)}});
  const latest=await read(companyId);
  if(!latest.lease||latest.lease.actor!==lease.actor||latest.lease.endpoint!==lease.endpoint||latest.lease.started!==lease.started||latest.lease.until<=Date.now())return "inactive" as const;
  const result=await sendInboxPush(lease.endpoint,config.key,config.subject,fetch,{keys:lease.keys,payload});
  if(result==="expired"){
   try{const stale=await read(companyId);if(stale.lease?.started===lease.started&&stale.lease.endpoint===lease.endpoint&&stale.lease.actor===lease.actor)await write(stale,null);}catch{}
  }
  return result;
 }catch{return "not_confirmed" as const;}
}
