import {readChat} from "./chatdesk-store";
import {readProspectState} from "./chatdesk-prospect-store";
import {databaseFetch} from "./supabase-rest";
import {commitJsonState} from "./state-commit";
import {applyProspectFolderReply,prospectFolderReply} from "./chatdesk-prospect-reply";
import type {AdditionalWhatsAppChannel} from "./whatsapp-channel-identity";
import {isWhatsAppMarketingBlocked} from "./whatsapp-channel-optout";
/** Runs after authenticated webhook persistence; retries only optimistic state conflict. */
export async function recordProspectFolderReply(companyId:string,phone:string,accountNumber:string,eventId:string,channel?:AdditionalWhatsAppChannel){
 for(let attempt=0;attempt<2;attempt++){
  const chat=await readChat(companyId,phone,channel);
  if(!chat||chat.phone!==phone||chat.optOut||await isWhatsAppMarketingBlocked(companyId,phone))return;
  const evidence=prospectFolderReply(chat,companyId,accountNumber,eventId);
  if(!evidence?.interest)return;
  const {state,db,id,headers,previous}=await readProspectState(companyId);
  const next=applyProspectFolderReply(state,evidence,new Date().toISOString());
  if(!next)return;
  if(Buffer.byteLength(JSON.stringify(next))>3000000)return;
  const result=await commitJsonState(databaseFetch,db.url,headers,id,previous,next);
  if(result.ok)return;
  if(!result.conflict)throw Error("Registro comercial não confirmado.");
 }
}
