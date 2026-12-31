import type {chatAccess} from "./chatdesk-store";
import {loadAutonomousState} from "./proar-autonomous-store";
import {findEmployeeIdentity} from "./employee-job-title";

// Revalidar apenas o próprio cadastro da empresa autenticada. O cargo não
// altera permissões, setor, perfil ou a identidade usada pela auditoria.
export async function chatActorWithJobTitle(access:NonNullable<ReturnType<typeof chatAccess>>){
 const actor=access.actor;
 // Identidade visual solicitada somente para o tenant da PolarTech.
 const signatureCompany=access.companyId==="polartech-principal"?"Polartech ❄️":undefined;
 try {
   const {state}=await loadAutonomousState(access.companyId);
   const identity=findEmployeeIdentity(state,access.companyId,actor.username);
   return {...actor,displayName:identity?.displayName||actor.displayName,jobTitle:identity?.jobTitle||"",signatureCompany};
 } catch { return {...actor,jobTitle:"",signatureCompany}; }
}
