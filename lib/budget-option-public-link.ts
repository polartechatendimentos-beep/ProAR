import {createHash} from "node:crypto";
import {optionReleaseStatus,type OptionRelease} from "./budget-option-release.ts";
import type {prepareBudgetOptionsOffer} from "./budget-option-offer.ts";
type Plan=ReturnType<typeof prepareBudgetOptionsOffer>;
export type PublicOptionDecision={decision:"Aprovado"|"Recusado";name:string;at:string;selectedTier?:string;label?:string;total?:number};
export type OptionPublicLink={schema:1;companyId:string;budgetId:string;revision:number;version:string;releaseRevision:number;token:string;decision?:PublicOptionDecision};
export const optionPublicLinkId=(companyId:string,budgetId:string)=>"budgetoptionlink-"+createHash("sha256").update(JSON.stringify([companyId,budgetId])).digest("hex");
const versionValid=(v:unknown)=>typeof v==="string"&&/^multi-v1-[0-9a-f]{64}$/.test(v);
export const validOptionToken=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{32}$/.test(v);
const validName=(v:unknown):v is string=>typeof v==="string"&&v.length>=3&&v.length<=120&&v===v.replace(/\s+/g," ").trim();
export function readOptionPublicLink(raw:unknown,companyId:string,budgetId:string):OptionPublicLink{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Vínculo da proposta inválido.");
 const row=raw as OptionPublicLink,d=row.decision;
 if(row.schema!==1||row.companyId!==companyId||row.budgetId!==budgetId||!versionValid(row.version)||!validOptionToken(row.token)||!Number.isSafeInteger(row.revision)||row.revision<1||!Number.isSafeInteger(row.releaseRevision)||row.releaseRevision<1)throw Error("Vínculo da proposta inválido.");
 if(d&&(!["Aprovado","Recusado"].includes(d.decision)||!validName(d.name)||typeof d.at!=="string"||!Number.isFinite(Date.parse(d.at))||(d.decision==="Aprovado"?typeof d.selectedTier!=="string"||!["Bom","Melhor","Ótimo"].includes(d.label||"")||typeof d.total!=="number"||!Number.isFinite(d.total)||d.total<=0: d.selectedTier!==undefined||d.label!==undefined||d.total!==undefined)))throw Error("Resposta exige revisão.");
 return row;
}
function requireRelease(plan:Plan,release:OptionRelease|null,companyId:string,budgetId:string,version:unknown,releaseRevision:unknown){
 if(!release||release.companyId!==companyId||release.budgetId!==budgetId||optionReleaseStatus(release,plan)!=="released"||version!==plan.version||releaseRevision!==release.revision)throw Error("A proposta não está mais liberada. Solicite o link vigente.");
 return release;
}
export function issueOptionPublicLink(input:{companyId:string;budgetId:string;plan:Plan;release:OptionRelease|null;prior:OptionPublicLink|null;version:unknown;releaseRevision:unknown;confirmed:unknown;token:string}){
 const {companyId,budgetId,plan,release,version,releaseRevision}=input;
 const current=requireRelease(plan,release,companyId,budgetId,version,releaseRevision);
 if(input.confirmed!==true||!validOptionToken(input.token))throw Error("Confirme a versão para criar o link.");
 const prior=input.prior?readOptionPublicLink(input.prior,companyId,budgetId):null;
 if(prior?.version===plan.version&&prior.releaseRevision===current.revision)return {record:prior,changed:false};
 if(prior?.decision)throw Error("Esta proposta já recebeu resposta. Crie um novo orçamento para outras condições.");
 const record:OptionPublicLink={schema:1,companyId,budgetId,version:plan.version,releaseRevision:current.revision,token:input.token,revision:(prior?.revision??0)+1};
 return {record,changed:true};
}
export function publicOptionView(row:OptionPublicLink,plan:Plan,release:OptionRelease|null){
 requireRelease(plan,release,row.companyId,row.budgetId,row.version,row.releaseRevision);
 const decision=row.decision;
 if(decision?.decision==="Aprovado"){
  const selected=plan.tiers.find(t=>t.visible.tier===decision.selectedTier)?.visible;
  if(!selected||selected.label!==decision.label||selected.total!==decision.total)throw Error("Resposta exige revisão.");
 }
 return {...plan.common,version:plan.version,releaseRevision:row.releaseRevision,options:plan.tiers.map(t=>t.visible),decision:decision??null};
}
export function decideOptionPublicLink(row:OptionPublicLink,plan:Plan,release:OptionRelease|null,input:{version?:unknown;releaseRevision?:unknown;confirmed?:unknown;decision?:unknown;selectedTier?:unknown;name?:unknown},now:string){
 publicOptionView(row,plan,release);
 if(input.version!==row.version||input.releaseRevision!==row.releaseRevision||input.confirmed!==true||!["Aprovado","Recusado"].includes(String(input.decision))||!Number.isFinite(Date.parse(now)))throw Error("Confirme a versão apresentada.");
 const name=typeof input.name==="string"?input.name.replace(/\s+/g," ").trim():"";
 if(!validName(name))throw Error("Informe seu nome.");
 const selected=plan.tiers.find(t=>t.visible.tier===input.selectedTier)?.visible;
 if(input.decision==="Aprovado"&&!selected||input.decision==="Recusado"&&input.selectedTier!==undefined&&input.selectedTier!==null&&input.selectedTier!=="")throw Error("Escolha explicitamente uma alternativa para aprovar ou desmarque para recusar.");
 const decision:PublicOptionDecision=input.decision==="Aprovado"?{decision:"Aprovado",name,at:now,selectedTier:selected!.tier,label:selected!.label,total:selected!.total}:{decision:"Recusado",name,at:now};
 if(row.decision){
  if(row.decision.decision===decision.decision&&row.decision.name===decision.name&&row.decision.selectedTier===decision.selectedTier)return {record:row,changed:false};
  throw Error("A resposta desta proposta já foi registrada.");
 }
 return {record:{...row,revision:row.revision+1,decision},changed:true};
}
