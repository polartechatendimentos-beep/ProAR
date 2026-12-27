import type {ChatConversation,LocalChatSettings} from "./chatdesk-local.ts";
import type {RelayRecord} from "./proar-technical-relay-store";
import {planTechnicalRelay,technicalCommandReference,type RelayEvent,type RelayPlan} from "./proar-technical-relay.ts";
import {activeTechnicalChatOwner} from "./proar-technical-chat-owner-state.ts";
import {technicalChatOwnerKey} from "./proar-technical-chat-owner.ts";
import {technicalHandoffTargets,isTechnicalRecipient} from "./proar-technical-recipients.ts";
type Dependencies={
 settings:(companyId:string)=>Promise<LocalChatSettings>;
 record:(companyId:string,reference:string)=>Promise<RelayRecord|null>;
 chat:(companyId:string,phone:string,channel:"principal"|"2"|"3"|"4")=>Promise<ChatConversation|null>;
 verify:(event:RelayEvent)=>Promise<boolean>;
 reserve:(record:RelayRecord,event:RelayEvent,now:number)=>Promise<boolean>;
 commit:(record:RelayRecord,next:RelayPlan["state"])=>Promise<RelayRecord>;
 secret:string;
 enabled:boolean;
};
type Outcome={status:"ignored"|"blocked"|"saved"|"pending_dispatch";reply?:string;reference?:string;revision?:number};
const blocked=():Outcome=>({status:"blocked",reply:"Atendimento ou autorização não confirmados. Abra a Central."});
/** Coordinates only authenticated private inbound events. It never invokes any
 * sender, makes an ERP change or reports a customer message as delivered.
 * Confirmed text is persisted so a crash before dispatch cannot lose it.
 * The feature remains disabled until the real webhook, final dispatch and
 * reconciliation are connected and validated separately. */
export async function processTechnicalCommand(event:RelayEvent,deps:Dependencies,now=Date.now()):Promise<Outcome>{
 const reference=technicalCommandReference(event.text);
 if(!deps.enabled||!reference||!deps.secret||!event.companyId||!event.origin.accountNumber||!["principal","2","3","4"].includes(event.origin.channel))return {status:"ignored"};
 if(!Number.isFinite(event.at)||event.at>now+60_000||now-event.at>5*60_000||!event.id||event.id.length>160)return blocked();
 const settings=await deps.settings(event.companyId);
 if(settings.companyId!==event.companyId||!settings.botEnabled||!isTechnicalRecipient(settings.profile,event.phone))return blocked();
 if(!await deps.verify(event))return blocked();
 const record=await deps.record(event.companyId,reference);
 if(!record||record.companyId!==event.companyId||record.reference!==reference||record.state.expiresAt<=now)return blocked();
 const c=record.state,origin=event.origin;
 if(c.connection.channel!==origin.channel||c.connection.accountNumber!==origin.accountNumber||c.connection.instance!==origin.instance)return blocked();
 const chat=await deps.chat(event.companyId,c.customerPhone,origin.channel as "principal"|"2"|"3"|"4");
 if(!chat||!technicalHandoffTargets(settings,chat,record.botId,origin as import("./whatsapp-account-origin.ts").WhatsAppOrigin).some(t=>t.phone===event.phone))return blocked();
 const result=planTechnicalRelay(c,event,{companyId:event.companyId,customerPhone:c.customerPhone,connection:origin,handoffPending:true,assignedInCentral:Boolean(chat.assignee),optOut:chat.optOut},now);
 if(result.status==="blocked")return {status:"blocked",reply:result.reply};
 const owner=activeTechnicalChatOwner(chat,now),ownerKey=technicalChatOwnerKey(event.companyId,reference,event.phone,deps.secret);
 if(result.status==="claimed"){
  if(!await deps.reserve(record,event,now))return blocked();
 }else if(!owner||owner.reference!==reference||owner.ownerKey!==ownerKey||owner.botId!==record.botId)return blocked();
 const confirmed=await deps.commit(record,result.state);
 if(confirmed.companyId!==event.companyId||confirmed.reference!==reference||confirmed.revision!==record.revision+1||!confirmed.state.processed.includes(event.id)||confirmed.state.ownerPhone!==event.phone)return blocked();
 if(result.status==="ready_to_dispatch"){
  if(confirmed.state.pendingDispatch?.requestId!==result.dispatch?.requestId||confirmed.state.pendingDispatch?.confirmationEventId!==event.id)return blocked();
  return {status:"pending_dispatch",reply:"Resposta confirmada e registrada. O envio ainda está pendente de conferência.",reference,revision:confirmed.revision};
 }
 return {status:"saved",reply:result.reply,reference,revision:confirmed.revision};
}
