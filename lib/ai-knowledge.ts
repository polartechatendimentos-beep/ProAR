import { databaseFetch } from "./supabase-rest";
import { safeCompanyId } from "./openai-credential";
import { commitJsonState } from "./state-commit";
import { resolveTenantDb, tenantHeaders } from "./tenant-rest";

export type AiKnowledgeEntry = {
  id: string;
  topic: string;
  question: string;
  answer: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
  revision?: number;
};
const stateId = (companyId: string) => `ai-knowledge-${safeCompanyId(companyId)}`;
const suggestionStateId = (companyId: string) => `ai-knowledge-suggestions-${safeCompanyId(companyId)}`;

export type AiKnowledgeSuggestion = {
  id: string;
  topic: string;
  question: string;
  answer: string;
  createdAt: string;
  createdBy: string;
};

type Snapshot<T>={company:string;id:string;db:Awaited<ReturnType<typeof resolveTenantDb>>;previous:Record<string,unknown>|null;items:T[]};
const approved=(v:unknown):v is AiKnowledgeEntry=>Boolean(v&&typeof v==="object"&&typeof (v as AiKnowledgeEntry).id==="string"&&typeof (v as AiKnowledgeEntry).topic==="string"&&typeof (v as AiKnowledgeEntry).question==="string"&&typeof (v as AiKnowledgeEntry).answer==="string");
async function snapshot<T>(company:string,id:string,key:"entries"|"suggestions",valid:(v:unknown)=>v is T,limit:number):Promise<Snapshot<T>>{
  if(!company||safeCompanyId(company)!==company)throw Error("Escopo de empresa inválido.");
  const db=await resolveTenantDb(company);
  if(!db.url||!db.key)throw Error("Base indisponível.");
  const response=await databaseFetch(`${db.url}/rest/v1/proar_state?id=eq.${encodeURIComponent(id)}&select=payload`,{headers:tenantHeaders(db.key),cache:"no-store"});
  if(!response.ok)throw Error("Base indisponível.");
  const rows=await response.json() as {payload:Record<string,unknown>}[];
  const previous=rows[0]?.payload??null;
  if(previous?.companyId!==undefined&&previous.companyId!==company)throw Error("Escopo de empresa inválido.");
  const values=previous?.[key];
  return {company,id,db,previous,items:Array.isArray(values)?values.filter(valid).slice(0,limit):[]};
}
export function readAiKnowledgeSnapshot(company:string){
 return snapshot(company,stateId(company),"entries",approved,1600);
}
export function readAiKnowledgeSuggestionSnapshot(company:string){
 return snapshot(company,suggestionStateId(company),"suggestions",(value:unknown):value is AiKnowledgeSuggestion=>approved(value),500);
}
export async function readAiKnowledge(company:string):Promise<AiKnowledgeEntry[]>{
 try{return (await readAiKnowledgeSnapshot(company)).items;}catch{return [];}
}
export async function readAiKnowledgeSuggestions(company:string):Promise<AiKnowledgeSuggestion[]>{
 try{return (await readAiKnowledgeSuggestionSnapshot(company)).items;}catch{return [];}
}
async function save<T>(current:Snapshot<T>,key:"entries"|"suggestions",items:T[]){
 const revision=typeof current.previous?.revision==="number"?current.previous.revision+1:1;
 return commitJsonState(databaseFetch,current.db.url,tenantHeaders(current.db.key),current.id,current.previous,{
  ...(current.previous||{}),companyId:current.company,revision,[key]:items,updatedAt:new Date().toISOString()
 }).catch(()=>({ok:false as const,conflict:false,status:502}));
}
export function writeAiKnowledge(current:Snapshot<AiKnowledgeEntry>,entries:AiKnowledgeEntry[]){
 return save(current,"entries",entries.slice(0,1600));
}
export function writeAiKnowledgeSuggestions(current:Snapshot<AiKnowledgeSuggestion>,suggestions:AiKnowledgeSuggestion[]){
 return save(current,"suggestions",suggestions.slice(0,500));
}
