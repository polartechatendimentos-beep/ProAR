import type {ChatConversation} from "./chatdesk-local";
import type {chatAccess} from "./chatdesk-store";
import {hasPermission} from "./permissions";
import {loadAutonomousState} from "./proar-autonomous-store";
import {enrichDirectoryNames,withoutDirectoryName} from "./chatdesk-directory-name";

/** The authenticated queue already applies sector/tenant access. Never modify
 * persisted chats; only expose a directory label to users who can view customers.
 * Read once per requested page, and keep the queue usable if ERP is unavailable. */
export async function directoryNamesForVisibleChats(access:NonNullable<ReturnType<typeof chatAccess>>,chats:readonly ChatConversation[]):Promise<ChatConversation[]>{
 const clean=chats.map(withoutDirectoryName);
 if(!clean.length||!hasPermission(access.session,"clientes.visualizar"))return clean;
 try{
  const {state}=await loadAutonomousState(access.companyId);
  return enrichDirectoryNames(clean,access.companyId,state.customers);
 }catch{return clean;}
}
