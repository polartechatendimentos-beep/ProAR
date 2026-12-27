import {createHash} from "node:crypto";
import {get,put} from "@vercel/blob";
import {chatDb} from "./chatdesk-store";
import {databaseFetch} from "./supabase-rest";
import {tenantHeaders} from "./tenant-rest";
import {commitJsonState} from "./state-commit";
import {artifactHash} from "./proar-attendance-artifact-proof";
import {validOriginalPdf,type FinancialArtifactTarget} from "./proar-financial-artifact";
type Stored={companyId:string;target:FinancialArtifactTarget;sha256:string;uploadedBy:string;uploadedAt:string;source:"employee-reviewed-original";revision:number};
const id=(company:string,target:FinancialArtifactTarget)=>"attendance-financial-artifact:"+createHash("sha256").update(JSON.stringify([company,target.kind,target.recordId])).digest("hex");
const path=(company:string,sha:string)=>"proar-private/attendance-documents/"+createHash("sha256").update(company).digest("hex")+"/"+sha+".pdf";
async function row(companyId:string,target:FinancialArtifactTarget){
 const db=await chatDb(companyId),r=await databaseFetch(db.url+"/rest/v1/proar_state?select=payload&id=eq."+encodeURIComponent(id(companyId,target))+"&limit=2",{headers:tenantHeaders(db.key),cache:"no-store"});
 if(!r.ok)throw Error("Cópia registrada indisponível.");
 const rows=await r.json();if(!Array.isArray(rows)||rows.length>1)throw Error("Registro duplicado.");
 const p=rows[0]?.payload as Stored|undefined;
 if(p&&(p.companyId!==companyId||p.target?.recordId!==target.recordId||p.target?.kind!==target.kind||p.source!=="employee-reviewed-original"||! /^[a-f0-9]{64}$/.test(p.sha256)||!Number.isSafeInteger(p.revision)))throw Error("Documento ou empresa incompatível.");
 return {db,previous:p??null};
}
/** Register bytes only after the caller confirms the holder and the original
 * issued/bank document. Content-addressed private storage, not a public URL. */
export async function registerFinancialArtifact(companyId:string,target:FinancialArtifactTarget,bytes:Uint8Array,actor:string){
 if(!validOriginalPdf(bytes)||!actor)throw Error("Selecione o PDF original de até 4 MB.");
 const sha256=artifactHash(bytes),{db,previous}=await row(companyId,target);
 if(previous?.sha256===sha256&&previous.target.fingerprint===target.fingerprint)return {saved:true};
 await put(path(companyId,sha256),Buffer.from(bytes),{access:"private",contentType:"application/pdf",addRandomSuffix:false,allowOverwrite:true});
 const next:Stored={companyId,target,sha256,source:"employee-reviewed-original",uploadedBy:actor,uploadedAt:new Date().toISOString(),revision:(previous?.revision??0)+1};
 const result=await commitJsonState(databaseFetch,db.url,tenantHeaders(db.key),id(companyId,target),previous as unknown as Record<string,unknown>|null,next as unknown as Record<string,unknown>);
 if(!result.ok)throw Error("Registro da cópia mudou. Atualize antes de repetir.");
 return {saved:true};
}
export async function readFinancialArtifact(companyId:string,target:FinancialArtifactTarget){
 const {previous:p}=await row(companyId,target);
 if(!p||p.target.customerId!==target.customerId||p.target.fingerprint!==target.fingerprint)return null;
 const result=await get(path(companyId,p.sha256),{access:"private"}).catch(()=>null);
 if(!result||result.statusCode!==200||!result.stream)return null;
 const reader=result.stream.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4_000_000){await reader.cancel();return null;}chunks.push(value);}}finally{reader.releaseLock();}
 const bytes=Buffer.concat(chunks);if(!validOriginalPdf(bytes)||artifactHash(bytes)!==p.sha256)return null;
 return {bytes,source:p.source};
}

/** Compare current registered original without downloading a second copy. */
export async function financialArtifactMatches(companyId:string,target:FinancialArtifactTarget,sha256:string){
 const {previous:p}=await row(companyId,target);
 return Boolean(p&&p.target.customerId===target.customerId&&p.target.fingerprint===target.fingerprint&&p.sha256===sha256);
}
