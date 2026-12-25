import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {runInNewContext} from "node:vm";
import {stripTypeScriptTypes} from "node:module";
import {createHash,createECDH,randomBytes} from "node:crypto";
import {safePushEndpoint,pushKeys,changedInbox,validatePushSubscriptionKeys,allowedPushOperator,inboxInboundKey,selectImmediateInbound,inboxConversationTarget} from "../lib/chatdesk-inbox-push.ts";
import {PUSH_DEVICE_LIMIT,pushSlotStorageId,choosePushSlot,activePushSlots,pushLeaseExpiry,pushLeaseHours,pushDeviceLabel} from "../lib/inbox-push-devices.ts";
import {mergePushHealth,publicPushHealth} from "../lib/inbox-push-health.ts";
import {pushPreferences,hasPushChannels,samePushPreferences,filterAgendaSignals} from "../lib/inbox-push-preferences.ts";
import {agendaPushSignals,newAgendaPush} from "../lib/agenda-push-alerts.ts";
import {agendaToday} from "../lib/agenda-calendar.ts";
const source=stripTypeScriptTypes(await readFile(new URL("../lib/chatdesk-inbox-push-store.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
const company="fixture-company",actor="admin",endpoint="https://fcm.googleapis.com/fcm/send/test-device-123";
// getPrivateKey() drops a leading zero byte about once in 300 keys; pushKeys needs 32.
const key=createECDH("prime256v1");do key.generateKeys();while(key.getPrivateKey().length!==32);
const client=createECDH("prime256v1");client.generateKeys();
const subscription={p256dh:client.getPublicKey().toString("base64url"),auth:randomBytes(16).toString("base64url")};
const rows=new Map(),firstSlot="inbox-push:"+createHash("sha256").update(company).digest("hex");
let stored=null,failSave=false,failRead=false,failReadAfterWrite=false,failMail=false,queueReads=0,mailNext=10; const deliveries=[];
const cookie={name:"webmail-fixture",value:"opaque-test-value"};
class FixtureMail {
 on(){}
 async connect(){if(failMail)throw Error("fixture mail down");}
 async mailboxOpen(){this.mailbox={uidValidity:123,uidNext:mailNext};}
 close(){}
}
const api=runInNewContext(source+"\n({registerInboxPush,inboxPushStatus,revokeInboxPushDevice,revokeInboxPushByKey,runInboxPush,notifyInboxInbound,InboxPushRegistrationError})",{
 createHash,process:{env:{PROAR_PRIMARY_COMPANY_ID:company,PROAR_INBOX_PUSH_OPERATOR:actor,PROAR_INBOX_PUSH_ENABLED:"true",PROAR_INBOX_PUSH_PRIVATE_KEY:key.getPrivateKey().toString("base64url"),PROAR_INBOX_PUSH_SUBJECT:"mailto:fixture@example.com"}},
 pushKeys,safePushEndpoint,validatePushSubscriptionKeys,allowedPushOperator,changedInbox,inboxInboundKey,selectImmediateInbound,inboxConversationTarget,PUSH_DEVICE_LIMIT,pushSlotStorageId,choosePushSlot,activePushSlots,pushLeaseExpiry,pushLeaseHours,pushDeviceLabel,mergePushHealth,publicPushHealth,pushPreferences,hasPushChannels,samePushPreferences,filterAgendaSignals,agendaPushSignals,newAgendaPush,notificationPayload:channel=>({channel}),sendInboxPush:async(url,_key,_subject,_fetch,options)=>{deliveries.push({url,payload:options?.payload});return "accepted";},fetch:async()=>{throw Error("Unexpected external request");},
 requiredSecret:()=> "fixture-secret-for-push-test-only",assertActiveWhatsAppCompany:async id=>assert.equal(id,company),
 chatDb:async()=>({url:"https://db.invalid",key:"fixture"}),resolveTenantDb:async()=>({url:"https://db.invalid",key:"fixture",dedicated:true}),tenantHeaders:()=>({}),
 databaseFetch:async url=>{const id=new URL(url).searchParams.get("id")?.slice(3);if(id==="main")return {ok:true,json:async()=>[{payload:{_companyId:company,serviceOrders:[{id:"past",date:"2020-01-01",time:"08:00",status:"Agendada"},{id:"today",date:agendaToday(new Date()),time:"23:59",status:"Agendada"}]}}]};const row=rows.get(id);return {ok:!failRead,json:async()=>row?[{payload:structuredClone(row)}]:[]};},
 commitJsonState:async(_fetch,_url,_headers,id,previous,payload)=>{if(failSave||JSON.stringify(rows.get(id)??null)!==JSON.stringify(previous??null))return {ok:false};rows.set(id,structuredClone(payload));if(id===firstSlot)stored=structuredClone(payload);if(failReadAfterWrite)failRead=true;return {ok:true};},
 encryptTenantSecret:v=>v,decryptTenantSecret:v=>v,readWebmailAccounts:items=>items.length?new Map([["fixture",{name:cookie.name,id:"box",login:{}}]]):new Map(),ImapFlow:FixtureMail,
 listFullVisibleChats:async()=>{queueReads++;throw Error("queue unavailable in fixture");},chatSectors:[],AbortSignal,
});
const register=(mail=false,details=true,until=Date.now()+600000,keys=subscription,id=undefined)=>api.registerInboxPush(company,actor,endpoint,[],mail,until,keys,details,id);
const initial=await api.inboxPushStatus(company,actor);assert.equal(initial.active,false);
await assert.rejects(()=>register(true),e=>e.code==="mail_not_connected");
assert.equal(stored,null);
await assert.rejects(()=>register(false,true,Date.now()-1),e=>e.code==="session_expired");
await assert.rejects(()=>register(false,true,Date.now()+600000,{}),e=>e.code==="invalid_subscription");
failSave=true;await assert.rejects(()=>register(),e=>e.code==="save_failed");failSave=false;
const saved=await register();
assert.equal(saved.active,true);assert.equal(saved.showDetails,true);assert.equal(saved.mailboxes,0);
assert.equal(saved.deviceKey,createHash("sha256").update(endpoint).digest("hex"));
assert.equal(JSON.stringify(saved).includes(endpoint),false);
const reopened=await api.inboxPushStatus(company,actor);
assert.deepEqual({...reopened},{...saved});
const other=await api.inboxPushStatus(company,"other");assert.equal(other.active,false);assert.equal(other.deviceKey,null);
assert.equal((await register(false,false)).showDetails,false);
const registerMail=()=>api.registerInboxPush(company,actor,endpoint,[cookie],true,Date.now()+600000,subscription,false);
failMail=true;
const before=structuredClone(stored);
await assert.rejects(registerMail,e=>e.code==="mail_unavailable");
assert.deepEqual(stored,before);
assert.equal((await register()).active,true,"WhatsApp can be enabled even during a mail outage");
failMail=false;
assert.equal((await registerMail()).mailboxes,1);
assert.equal(JSON.parse(stored.encrypted).cursor.mail.box,"123:10");
assert.deepEqual(JSON.parse(stored.encrypted).cursor.wa,[]);
assert.equal(queueReads,0,"Activating either channel must not depend on reading the WhatsApp queue");
failReadAfterWrite=true;
await assert.rejects(()=>register(false,true),e=>e.code==="save_unconfirmed");
failReadAfterWrite=failRead=false;
assert.equal((await api.inboxPushStatus(company,actor)).showDetails,true,"Read can confirm the previous write without retrying");
const id="9143486e-db21-4381-932a-23b768c0ed9e";
const first=await register(false,true,Date.now()+600000,subscription,id);
const storedOnce=structuredClone(stored);
const replay=await register(false,true,Date.now()+600000,subscription,id);
assert.deepEqual({...first},{...replay});
assert.deepEqual(stored,storedOnce,"Transport retry must not rewrite an already confirmed lease");
await assert.rejects(()=>register(false,false,Date.now()+600000,subscription,id),e=>e.code==="save_unconfirmed");
await assert.rejects(()=>register(false,true,Date.now()+600000,subscription,"bad-id"),e=>e.code==="invalid_registration");
console.log("Push: confirmação persistida, restauração e falhas de inscrição.");

const computer="https://fcm.googleapis.com/fcm/send/test-computer-456",third="https://fcm.googleapis.com/fcm/send/test-third-789";
const cellBefore=structuredClone(stored);
const otherDevice=await api.registerInboxPush(company,actor,computer,[],false,Date.now()+10*3600000,subscription,false,undefined,false,8);
assert.equal(otherDevice.active,true);assert.equal(otherDevice.activeDevices,2);assert.equal(otherDevice.durationHours,8);
assert.equal(otherDevice.deviceKey,createHash("sha256").update(computer).digest("hex"));
assert.deepEqual(stored,cellBefore,"registering computer must not rewrite the phone slot");
assert.equal((await api.inboxPushStatus(company,actor,createHash("sha256").update(endpoint).digest("hex"))).active,true);
await assert.rejects(()=>api.registerInboxPush(company,actor,third,[],false,Date.now()+3600000,subscription,false),e=>e.code==="device_limit");
assert.equal((await api.revokeInboxPushDevice(company,actor,computer)).active,false);
assert.equal((await api.inboxPushStatus(company,actor,createHash("sha256").update(endpoint).digest("hex"))).active,true);
assert.deepEqual(stored,cellBefore,"revoking the computer leaves the phone's lease unchanged");

const phoneKey=createHash("sha256").update(endpoint).digest("hex");
const computerKey=createHash("sha256").update(computer).digest("hex");
const registerComputer=(label,id)=>api.registerInboxPush(company,actor,computer,[],false,Date.now()+10*3600000,subscription,false,id,false,8,label);
await assert.rejects(()=>registerComputer("untrusted label"),e=>e.code==="invalid_device_label");
const firstComputer=await registerComputer("Computador","8143486e-db21-4381-932a-23b768c0ed9e");
assert.equal(firstComputer.deviceLabel,"Computador");
assert.equal(firstComputer.devices.length,2);
assert.equal(firstComputer.devices.find(d=>d.deviceKey===computerKey).label,"Computador");
assert.equal(JSON.stringify(firstComputer.devices).includes(computer),false);
assert.equal(JSON.stringify(firstComputer.devices).includes("keys"),false);
assert.equal((await api.inboxPushStatus(company,"other")).devices.length,0);
const stale=firstComputer.devices.find(d=>d.deviceKey===computerKey);
await assert.rejects(()=>api.revokeInboxPushByKey(company,"other",stale.deviceKey,stale.leaseVersion),e=>e.code==="not_authorized");
const renewed=await registerComputer("Tablet","7143486e-db21-4381-932a-23b768c0ed9e");
const exact=renewed.devices.find(d=>d.deviceKey===computerKey);
assert.notEqual(stale.leaseVersion,exact.leaseVersion);
await assert.rejects(()=>api.revokeInboxPushByKey(company,actor,stale.deviceKey,stale.leaseVersion),e=>e.code==="device_changed");
assert.equal((await api.inboxPushStatus(company,actor,computerKey)).active,true);
failSave=true;await assert.rejects(()=>api.revokeInboxPushByKey(company,actor,exact.deviceKey,exact.leaseVersion),e=>e.code==="save_unconfirmed");failSave=false;
assert.equal((await api.inboxPushStatus(company,actor,computerKey)).active,true);
assert.equal((await api.revokeInboxPushByKey(company,actor,exact.deviceKey,exact.leaseVersion)).revoked,true);
assert.equal((await api.inboxPushStatus(company,actor,computerKey)).active,false);
assert.equal((await api.inboxPushStatus(company,actor,phoneKey)).active,true);
assert.deepEqual(stored,cellBefore,"remote revocation must preserve the other device");
const finalStatus=await api.inboxPushStatus(company,actor,phoneKey);
assert.equal(finalStatus.devices.length,1);assert.equal(finalStatus.devices[0].deviceKey,phoneKey);
console.log("Push: rótulos por aparelho, isolamento e revogação remota com versão exata.");

const registerPrefs=(end,mail,agenda,wa,categories,id)=>api.registerInboxPush(company,actor,end,mail?[cookie]:[],mail,Date.now()+10*3600000,subscription,false,id,agenda,8,"Outro",wa,categories);
await assert.rejects(()=>registerPrefs(endpoint,false,false,false,[]),e=>e.code==="no_channels");
await assert.rejects(()=>registerPrefs(endpoint,false,true,false,[]),e=>e.code==="invalid_channels");
await assert.rejects(()=>registerPrefs(endpoint,false,true,false,["overdue","fake"]),e=>e.code==="invalid_channels");
const emailOnly=await registerPrefs(endpoint,true,false,false,[],"6143486e-db21-4381-932a-23b768c0ed9e");
assert.equal(emailOnly.includeWhatsApp,false);assert.equal(emailOnly.mailboxes,1);
const agendaOnly=await registerPrefs(computer,false,true,false,["overdue"],"5143486e-db21-4381-932a-23b768c0ed9e");
assert.equal(agendaOnly.includeWhatsApp,false);
assert.deepEqual(Array.from(agendaOnly.agendaCategories),["overdue"]);
await assert.rejects(()=>registerPrefs(computer,false,true,false,["today"],"5143486e-db21-4381-932a-23b768c0ed9e"),e=>e.code==="save_unconfirmed");
const beforeChecks=queueReads;mailNext=11;
await api.runInboxPush();
assert.equal(queueReads,beforeChecks,"disabled WhatsApp must not read its queue");
assert.equal(deliveries.length,2);
assert.equal(deliveries.find(d=>d.url===endpoint).payload.channel,"email");
const agendaDelivery=deliveries.find(d=>d.url===computer).payload;
assert.equal(agendaDelivery.channel,"agenda");
assert.equal(agendaDelivery.counts.overdue,1);assert.equal(agendaDelivery.counts.today,0);assert.equal(agendaDelivery.counts.upcoming,0);
assert.equal(await api.notifyInboxInbound(company,[{phone:"5517999999999",id:"fixture-event",at:new Date().toISOString()}]),"inactive");
assert.equal(deliveries.length,2,"disabled WhatsApp webhook must not deliver");
await registerPrefs(endpoint,true,false,true,[],"4143486e-db21-4381-932a-23b768c0ed9e");
mailNext=12;await api.runInboxPush();
assert.equal(queueReads,beforeChecks+1,"enabled WhatsApp was attempted");
assert.equal(deliveries.length,3,"mail remains independent during WhatsApp outage");
assert.equal(deliveries[2].payload.channel,"email");
assert.equal((await api.inboxPushStatus(company,actor,phoneKey)).health.check,"partial");
console.log("Push: preferências por aparelho aplicadas ao webhook e cron, com canais independentes.");
