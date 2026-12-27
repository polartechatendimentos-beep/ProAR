import {chatSettings,readChat,changeChat} from "./chatdesk-store";
import {loadAutonomousState} from "./proar-autonomous-store";
import {databaseFetch,masterDatabaseConfig,supabaseRest} from "./supabase-rest";
import {matchInboundCustomer} from "./proar-inbound-customer";
import {budgetLinkId,type BudgetLinkPayload} from "./budget-link";
import {serviceTrackingId,validTrackingId} from "./proar-service-tracking-proof";
import {npsRecordId} from "./service-order-nps";
import {crmConversationOrigin,quoteOriginMatches} from "./proar-crm-evidence";
import {planRelationshipNotice,reserveRelationshipNotice,relationshipStillAllowed,finishRelationshipNotice,type RelationshipEvidence} from "./proar-relationship-pilot";
import {authorizeAutomaticDelivery} from "./chatdesk-automatic-hold";
import {dispatchVerifiedEvolutionJob,evolutionJobId,reserveLegacyEvolutionSource} from "./evolution-jobs";
import {resolveVerifiedSender,verifiedSenderSource} from "./evolution-verified-sender";
import {evolutionConnection} from "./evolution-tenant";
import {extraEvolutionConfig} from "./evolution-extra-channel";
import {verifiedWhatsAppOrigin,type WhatsAppOrigin} from "./whatsapp-account-origin";
import {isWhatsAppContactBlocked} from "./whatsapp-channel-optout";
import {readChannelProfile} from "./whatsapp-channel-profile-store";
import type {ChatConversation,LocalChatSettings} from "./chatdesk-local";
import type {ActionState,ActionRow} from "./chatdesk-actions";
const lookup=async(id:string,ch:WhatsAppOrigin["channel"])=>ch==="principal"?(await evolutionConnection(id))?.config??null:extraEvolutionConfig(id,ch);
async function evidenceFor(companyId:string,state:ActionState,chat:ChatConversation):Promise<RelationshipEvidence|null>{
 const {url,key}=masterDatabaseConfig();if(!url||!key||!validTrackingId(companyId))return null;
 const response=await supabaseRest("proar_companies?select=id,status,slug&id=eq."+encodeURIComponent(companyId)+"&limit=2"),rows=response.ok?await response.json():null,c=Array.isArray(rows)&&rows.length===1?rows[0]:null;
 if(c?.id!==companyId||c.status!=="active"||typeof c.slug!=="string"||! /^[a-z0-9-]{1,63}$/.test(c.slug))return null;
 const read=async(id:string)=>{const r=await databaseFetch(url+"/rest/v1/proar_state?id=eq."+encodeURIComponent(id)+"&select=id,payload&limit=2",{headers:{apikey:key,Authorization:"Bearer "+key},cache:"no-store"});if(!r.ok)return null;const data=await r.json();return Array.isArray(data)&&data.every(row=>row.id===id)?data.map(row=>row.payload as ActionRow):null;};
 const match=matchInboundCustomer(state.customers,chat.phone);if(match.status!=="found")return null;
 const order=state.serviceOrders.find(o=>o.id===chat.orderId&&o.customerId===match.customerId),budgets=(state.moduleRecords["Orçamentos"]||[]).filter(q=>validTrackingId(q.id)&&q.customerId===match.customerId&&["Enviado","Aguardando retorno","Em negociação"].includes(String(q.status))&&quoteOriginMatches(q,chat)).slice(0,10);
 const [tracking,answers,links]=await Promise.all([order&&validTrackingId(order.id)?read(serviceTrackingId(companyId,order.id)):Promise.resolve(null),order&&validTrackingId(order.id)?read(npsRecordId(companyId,order.id)):Promise.resolve(null),Promise.all(budgets.map(q=>read(budgetLinkId(companyId,q.id))))]);
 return {slug:c.slug,tracking:tracking?.length===1?tracking[0]:undefined,npsAnswers:answers,budgets:links.flatMap(r=>r?.length===1?[r[0] as unknown as BudgetLinkPayload]:[])};
}
export async function runRelationshipPilot(companyId:string,settings:LocalChatSettings,attempted:Set<string>,deadline:number){
 const phone=settings.botTestPhone;if(process.env.PROAR_RELATIONSHIP_PILOT_ENABLED!=="true"||!phone||settings.companyId!==companyId||!settings.autonomous?.relationshipNotifyEnabled||Date.now()>deadline-20000||await isWhatsAppContactBlocked(companyId,phone))return null;
 const storage=await loadAutonomousState(companyId),state=storage.state;
 const chats=await Promise.all(([undefined,"2","3","4"] as const).map(async channel=>({channel,chat:await readChat(companyId,phone,channel)})));
 const plans=await Promise.all(chats.map(async({channel,chat})=>{if(!chat)return null;const origin=crmConversationOrigin(chat);if(!origin)return null;const evidence=await evidenceFor(companyId,state,chat);if(!evidence)return null;const n=planRelationshipNotice(state,settings,chat,origin,evidence);return n?{channel,chat,origin,n}:null;}));
 const eligible=plans.filter((p):p is NonNullable<typeof p>=>Boolean(p));if(eligible.length!==1)return null;
 const {channel,chat,origin,n}=eligible[0];
 if(n.orderId&&chats.filter(c=>c.chat?.orderId===n.orderId).length!==1||n.legacySourceId&&attempted.has(evolutionJobId(companyId,n.legacySourceId)))return null;
 for(const c of chats){const o=c.chat&&crmConversationOrigin(c.chat);if(o&&attempted.has(evolutionJobId(companyId,verifiedSenderSource(n.sourceId,o))))return null;}
 const profile=channel?await readChannelProfile(companyId,channel):null;
 if(channel&&(process.env.PROAR_EVOLUTION_ADDITIONAL_AUTOMATION_ENABLED!=="true"||!profile?.assistantPilot||profile.assistantPilot.instance!==origin.instance||profile.assistantPilot.accountNumber!==origin.accountNumber||Date.parse(n.sourceAt)<=Date.parse(profile.assistantPilot.activatedAt)))return null;
 if(!await resolveVerifiedSender(companyId,origin,lookup,verifiedWhatsAppOrigin)||Date.now()>deadline-12000)return null;
 if(n.legacySourceId&&!await reserveLegacyEvolutionSource(companyId,n.legacySourceId,verifiedSenderSource(n.sourceId,origin),phone))return null;
 const claimId="relationship-reservation:"+n.id.slice("relationship:".length),at=new Date().toISOString(),claim=await databaseFetch(storage.url+"?on_conflict=id",{method:"POST",headers:{...storage.headers,Prefer:"resolution=ignore-duplicates,return=representation"},body:JSON.stringify({id:claimId,payload:{companyId,sourceId:n.sourceId,claimedAt:at},updated_at:at})});
 if(!claim.ok)return null;const rows=await claim.json();if(!Array.isArray(rows)||rows.length!==1||rows[0]?.id!==claimId)return null;
 const reserved=await changeChat(companyId,phone,c=>c&&c.revision===chat.revision?reserveRelationshipNotice(c,n):null,channel);
 if(!reserved.changed||!reserved.chat)return null;
 let status="unknown",providerId:string|undefined;
 try{
  const dispatched=await dispatchVerifiedEvolutionJob(companyId,n.sourceId,origin,phone,n.text,async()=>{
   if(process.env.PROAR_RELATIONSHIP_PILOT_ENABLED!=="true"||Date.now()>deadline||await isWhatsAppContactBlocked(companyId,phone))return false;
   const [current,latest,p]=await Promise.all([chatSettings(companyId),loadAutonomousState(companyId),channel?readChannelProfile(companyId,channel):Promise.resolve(null)]);
   if(current.revision!==settings.revision||latest.state._revision!==state._revision||channel&&(process.env.PROAR_EVOLUTION_ADDITIONAL_AUTOMATION_ENABLED!=="true"||p?.revision!==profile?.revision))return false;
   const evidence=await evidenceFor(companyId,latest.state,chat);if(!evidence)return false;
   return (await changeChat(companyId,phone,c=>c&&c.revision===reserved.chat!.revision&&relationshipStillAllowed(latest.state,current,c,n,evidence)?authorizeAutomaticDelivery(c,n.id):null,channel)).changed;
  });
  status=dispatched.status==="duplicate"?"unknown":dispatched.status;
  if(status==="accepted"&&"messageId" in dispatched&&typeof dispatched.messageId==="string")providerId=dispatched.messageId;else if(status==="accepted")status="unknown";
 }catch{/* Preserve one possible attempt; never resend automatically. */}
 await changeChat(companyId,phone,c=>c?finishRelationshipNotice(c,n,status,providerId):null,channel);
 return status;
}
