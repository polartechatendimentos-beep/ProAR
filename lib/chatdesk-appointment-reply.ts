import { parseAppointmentReply, uniqueAppointmentCustomer, appointmentSource, appointmentReplyAllowed, type ActionState } from "./chatdesk-actions";
import { resolveTenantDb, tenantHeaders } from "./tenant-rest";
import { databaseFetch, commitNeonOperationalState, PRIMARY_DATABASE_URL } from "./supabase-rest";
import {appointmentOriginAllowed} from "./proar-appointment-origin";
import type {WhatsAppOrigin} from "./whatsapp-account-origin";
import {verifiedSenderSource,resolveVerifiedSender} from "./evolution-verified-sender";
import {evolutionConnection} from "./evolution-tenant";
import {extraEvolutionConfig} from "./evolution-extra-channel";
import {verifiedWhatsAppOrigin} from "./whatsapp-account-origin";
import {readChat} from "./chatdesk-store";
import {inboundMatchTarget} from "./proar-inbound-customer";
import {additionalChannel} from "./whatsapp-channel-identity";
import {isWhatsAppContactBlocked} from "./whatsapp-channel-optout";
import { evolutionJobId } from "./evolution-jobs";
import { prepareOperationalState, independentOperationalRows } from "./operational-ledger";
/** Only a verified webhook may call this. It records confirmation, timeline and the matching agenda status; never changes a slot, cancels or creates records. */
export async function recordAppointmentReply(companyId: string, event: {id:string;phone:string;text:string;at:string}, origin?:WhatsAppOrigin) {
  const reply = parseAppointmentReply(event.text);
  if (!reply||!origin?.accountNumber) return false;
  const db = await resolveTenantDb(companyId);
  if (!db.url || !db.key) throw new Error("Base indisponível.");
  const headers = tenantHeaders(db.key), id = db.dedicated ? "main" : companyId;
  for (let attempt=0;attempt<3;attempt++) {
    const response = await databaseFetch(`${db.url}/rest/v1/proar_state?id=eq.${encodeURIComponent(id)}&select=payload&limit=1`,{headers,cache:"no-store"});
    if (!response.ok) throw new Error("Agenda indisponível.");
    const state = (await response.json())[0]?.payload as ActionState & {_companyId?:string};
    if (!state || state._companyId !== companyId) return false;
    const matching=state.serviceOrders.filter(row=>String(row.id).toUpperCase().replace(/^#/,"")===reply.orderId.replace(/^#/,""));
    if(matching.length!==1)return false;
    const order=matching[0];
    if (!order || order.appointmentReplyMessageId === event.id) return false;
    // The original send check may predate a duplicate cadastro entered for this number.
    // Resolve again from the current tenant state before accepting the WhatsApp reply.
    const customer = uniqueAppointmentCustomer(state.customers,event.phone);
    if (!customer || customer.id !== order.customerId) return false;
    const original=appointmentSource(order),scoped=verifiedSenderSource(original,origin);
    const readJob=async(source:string)=>{const r=await databaseFetch(`${db.url}/rest/v1/proar_state?id=eq.${encodeURIComponent(evolutionJobId(companyId,source))}&select=payload&limit=2`,{headers,cache:"no-store"});if(!r.ok)throw Error("Histórico indisponível.");const data=await r.json();return Array.isArray(data)&&data.length===1?data[0]?.payload:null;};
    const jobs=await Promise.all([readJob(original),readJob(scoped)]),accepted=jobs.filter(j=>j?.companyId===companyId&&appointmentOriginAllowed(j,origin,event.phone)&&appointmentReplyAllowed(order,customer,event.phone,event.at,j));
    if(accepted.length!==1)return false;
    const job=accepted[0],channel=origin.channel==="principal"?undefined:additionalChannel(origin.channel);
    if(job.appointmentSourceId){
      if(order.whatsappConsent!==true||order.whatsappOptOut===true||customer.whatsappOptOut===true||await isWhatsAppContactBlocked(companyId,event.phone))return false;
      const chat=await readChat(companyId,event.phone,channel);
      if(!chat||!inboundMatchTarget(chat,companyId,event.phone,origin,event.id)||chat.optOut||chat.assignee||chat.botPaused||!await resolveVerifiedSender(companyId,origin,async(id,ch)=>ch==="principal"?(await evolutionConnection(id))?.config??null:extraEvolutionConfig(id,ch),verifiedWhatsAppOrigin))return false;
      const latest=await readChat(companyId,event.phone,channel);
      if(!latest||latest.revision!==chat.revision||!inboundMatchTarget(latest,companyId,event.phone,origin,event.id))return false;
    }
    // A delayed webhook must never overwrite a newer reply.
    if (Date.parse(String(order.appointmentConfirmedAt || "")) >= Date.parse(event.at)) return false;
    const next = structuredClone(state);
    const updated = next.serviceOrders.find(row=>row.id===order.id)!;
    Object.assign(updated,{appointmentConfirmation:reply.status,appointmentConfirmedAt:event.at,appointmentReplyMessageId:event.id,changeReason:"Resposta do cliente recebida no WhatsApp"});
    const previousStatus = String(updated.status);
    if (reply.status === "Confirmado" && ["Agendada", "Reagendada"].includes(previousStatus)) { updated.status = "Cliente confirmado"; updated.tone = "green"; }
    const timeline = Array.isArray(updated.timeline) ? updated.timeline : [];
    updated.timeline = [...timeline,{id:`wa-confirmation:${event.id}`,createdAt:event.at,previousStatus,status:String(updated.status),technician:String(updated.tech||""),internalNote:`WhatsApp: ${reply.status}. Resposta vinculada ao telefone do cliente.`,customerVisible:false,whatsappQueued:false}];
    const validated = prepareOperationalState(state,next,{username:`whatsapp:••••${event.phone.slice(-4)}`,displayName:"Cliente via WhatsApp",can:permission=>permission==="os.editar"});
    const revision = Number(state._revision || 0);
    const payload = {...validated,_revision:revision+1,_updatedAt:new Date().toISOString(),_companyId:companyId};
    if (db.url === PRIMARY_DATABASE_URL) {
      if (await commitNeonOperationalState(id,revision,payload,independentOperationalRows(companyId,payload,state))) return true;
    } else {
      const filter = state._revision === undefined ? "payload->>_revision=is.null" : `payload->>_revision=eq.${revision}`;
      const committed = await databaseFetch(`${db.url}/rest/v1/proar_state?id=eq.${encodeURIComponent(id)}&${filter}`,{method:"PATCH",headers:{...headers,Prefer:"return=representation"},body:JSON.stringify({payload,updated_at:payload._updatedAt})});
      if(!committed.ok)throw new Error("Não foi possível atualizar a confirmação.");
      if((await committed.json()).length)return true;
    }
  }
  throw new Error("Agenda alterada durante a confirmação. Reprocessamento necessário.");
}
