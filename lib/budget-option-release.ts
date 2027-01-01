import {createHash} from "node:crypto";
/** Dedicated server-authored release record; never part of the client-writable ERP draft. */
export type OptionReleaseEvent={revision:number;version:string;action:"release"|"revoke";actor:string;at:string};
export type OptionRelease={schema:1;companyId:string;budgetId:string;revision:number;version:string;state:"released"|"revoked";actor:string;at:string;history:OptionReleaseEvent[]};
type Plan={version:string;ready:boolean};
const versionValid=(v:unknown):v is string=>typeof v==="string"&&/^multi-v1-[0-9a-f]{64}$/.test(v);
const actorValid=(v:unknown):v is string=>typeof v==="string"&&v.trim().length>0&&v.length<=160;
const dateValid=(v:unknown):v is string=>typeof v==="string"&&Number.isFinite(Date.parse(v));
export const optionReleaseId=(companyId:string,budgetId:string)=>"budgetoptionrelease-"+createHash("sha256").update(JSON.stringify([companyId,budgetId])).digest("hex");
export function readOptionRelease(raw:unknown,companyId:string,budgetId:string):OptionRelease{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Registro de liberação inválido.");
 const row=raw as OptionRelease;
 if(row.schema!==1||row.companyId!==companyId||row.budgetId!==budgetId||!Number.isSafeInteger(row.revision)||row.revision<1||!versionValid(row.version)||!["released","revoked"].includes(row.state)||!actorValid(row.actor)||!dateValid(row.at)||!Array.isArray(row.history)||row.history.length!==row.revision||row.history.length>500)throw Error("Registro de liberação exige revisão.");
 for(let i=0;i<row.history.length;i++){
  const e=row.history[i];if(!e||e.revision!==i+1||!versionValid(e.version)||!["release","revoke"].includes(e.action)||!actorValid(e.actor)||!dateValid(e.at))throw Error("Histórico de liberação inválido.");
 }
 const latest=row.history.at(-1)!;
 if(latest.version!==row.version||latest.actor!==row.actor||latest.at!==row.at||latest.action!==(row.state==="released"?"release":"revoke"))throw Error("Histórico de liberação inconsistente.");
 return row;
}
export function optionReleaseStatus(prior:OptionRelease|null,plan:Plan){
 if(!prior)return "not-released" as const;
 if(prior.state==="revoked")return "revoked" as const;
 return prior.version===plan.version&&plan.ready?"released" as const:"stale" as const;
}
/** Only a current authenticated server actor and exact current preview may release.
 * Unknown or risky tiers cannot be approved through this command. Revocation
 * works even after costs change, and never accepts a client-supplied actor. */
export function transitionOptionRelease(input:{companyId:string;budgetId:string;plan:Plan;prior:OptionRelease|null;actor:string;now:string;action:"release"|"revoke";expectedRevision:unknown;expectedVersion:unknown;confirmed:unknown}){
 const {companyId,budgetId,plan,actor,now,action}=input;
 const prior=input.prior?readOptionRelease(input.prior,companyId,budgetId):null;
 if(!companyId||!budgetId||!actorValid(actor)||!dateValid(now)||!versionValid(plan.version)||input.confirmed!==true||!["release","revoke"].includes(action))throw Error("Confirme a operação de liberação.");
 if(input.expectedRevision!==(prior?.revision??0)||input.expectedVersion!==plan.version)throw Error("As alternativas ou a liberação mudaram. Confira novamente.");
 if(action==="release"&&!plan.ready)throw Error("Não libere propostas com margem pendente.");
 if(action==="revoke"&&!prior)throw Error("Não há liberação para revogar.");
 if(action==="release"&&prior?.state==="released"&&prior.version===plan.version||action==="revoke"&&prior?.state==="revoked")return {record:prior!,changed:false};
 const revision=(prior?.revision??0)+1;
 if(revision>500)throw Error("O histórico atingiu o limite. Crie uma nova proposta.");
 const version=action==="revoke"?prior!.version:plan.version;
 const event={revision,version,action,actor,at:now};
 const record:OptionRelease={schema:1,companyId,budgetId,revision,version,state:action==="release"?"released":"revoked",actor,at:now,history:[...(prior?.history??[]),event]};
 return {record,changed:true};
}
