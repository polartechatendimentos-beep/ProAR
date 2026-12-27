import {loadAutonomousState} from "./proar-autonomous-store";
import {employeeSignatureIdentity} from "./employee-public-identity";
import type {ChatActor} from "./chatdesk-local";
/** Lookup is server-side and scoped to the signed-in employee.
 * The signature cannot change the actor's access role, permissions or ID. */
export async function resolveChatSignatureActor(companyId:string,actor:ChatActor):Promise<ChatActor>{
 try{
  const {state}=await loadAutonomousState(companyId);
  const identity=employeeSignatureIdentity(state,companyId,actor.username);
  return identity?{...actor,signatureIdentity:identity}:actor;
 }catch{return actor;}
}
