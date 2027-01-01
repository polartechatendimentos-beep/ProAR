import {readOptionRelease,type OptionRelease} from "./budget-option-release.ts";
import {readOptionPublicLink,type OptionPublicLink} from "./budget-option-public-link.ts";
import {sameOptionImport} from "./budget-option-import.ts";
import {commitJsonState} from "./state-commit.ts";

/** One CAS record owns release, public token and immutable response. The
 * released revision remains a commercial version, distinct from storage CAS.
 * Schema 1 is the production internal-release record, upgraded on next write. */
export type OptionMaster={
 schema:2; companyId:string; budgetId:string; revision:number;
 release:OptionRelease; link:OptionPublicLink|null; token?:string;
};
export type OptionMasterSnapshot={raw:Record<string,unknown>;record:OptionMaster};
export function readOptionMaster(raw:unknown,companyId:string,budgetId:string):OptionMasterSnapshot{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Registro de proposta inválido.");
 const obj=raw as Record<string,unknown>;
 if(obj.schema===1){
  const release=readOptionRelease(raw,companyId,budgetId);
  if(Object.hasOwn(obj,"token")||Object.hasOwn(obj,"link")||Object.hasOwn(obj,"release"))throw Error("Liberação antiga exige conferência.");
  return {raw:obj,record:{schema:2,companyId,budgetId,revision:release.revision,release,link:null}};
 }
 const row=raw as OptionMaster;
 if(row.schema!==2||row.companyId!==companyId||row.budgetId!==budgetId||!Number.isSafeInteger(row.revision)||row.revision<1)throw Error("Registro de proposta inválido.");
 const release=readOptionRelease(row.release,companyId,budgetId);
 const link=row.link===null?null:readOptionPublicLink(row.link,companyId,budgetId);
 if(row.revision<release.revision||link&&(row.token!==link.token||link.releaseRevision>release.revision||link.decision&&(release.state!=="released"||link.releaseRevision!==release.revision||link.version!==release.version))||!link&&row.token!==undefined)throw Error("Histórico da proposta exige conferência.");
 return {raw:obj,record:row};
}
export function nextOptionMaster(prior:OptionMasterSnapshot|null,release:OptionRelease,link:OptionPublicLink|null):OptionMaster{
 const old=prior?.record;
 // A response is immutable, including refusal; new terms require a new quote.
 // Thus import cannot race with revoke, rotation or supersession after acceptance.
 if(old?.link?.decision&&(!sameOptionImport(old.release,release)||!sameOptionImport(old.link,link)))throw Error("Esta proposta já recebeu resposta. Preserve o histórico e crie outro orçamento para novas condições.");
 const revision=(old?.revision??0)+1;
 const next:OptionMaster={schema:2,companyId:release.companyId,budgetId:release.budgetId,revision,release,link,...(link?{token:link.token}:{})};
 readOptionMaster(next,release.companyId,release.budgetId);
 return next;
}
export async function commitOptionMaster(fetcher:(url:string,init:RequestInit)=>Promise<Response>,url:string,headers:Record<string,string>,id:string,prior:OptionMasterSnapshot|null,next:OptionMaster){
 const result=await commitJsonState(fetcher,url,headers,id,prior?.raw??null,next as unknown as Record<string,unknown>);
 if(!result.ok)throw Error("A proposta mudou simultaneamente ou a gravação não foi confirmada. Atualize antes de repetir.");
 const saved=readOptionMaster(result.payload,next.companyId,next.budgetId);
 if(!sameOptionImport(saved.record,next))throw Error("Gravação não confirmada. Confira a proposta antes de repetir.");
 return saved;
}
