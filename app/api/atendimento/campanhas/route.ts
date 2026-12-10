import {createHash} from "node:crypto";
import {NextRequest,NextResponse} from "next/server";
import {chatAccess,chatDb} from "@/lib/chatdesk-store";
import {assertActiveWhatsAppCompany} from "@/lib/evolution-tenant";
import {databaseFetch} from "@/lib/supabase-rest";
import {tenantHeaders} from "@/lib/tenant-rest";
import {commitJsonState} from "@/lib/state-commit";
import {applyCampaignCommand,parseCampaignCommand,CampaignError,CAMPAIGN_LIMIT,type CampaignState} from "@/lib/chatdesk-campaign-library";
import {scanMarketingAudience} from "@/lib/chatdesk-campaign-audience";
export const runtime="nodejs";
export const maxDuration=30;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const recordId=(companyId:string)=>"chatdesk-campaign-library:"+createHash("sha256").update(companyId).digest("hex");
async function readState(companyId:string){
 await assertActiveWhatsAppCompany(companyId);
 const db=await chatDb(companyId),id=recordId(companyId),headers=tenantHeaders(db.key);
 const response=await databaseFetch(`${db.url}/rest/v1/proar_state?select=payload&id=eq.${encodeURIComponent(id)}&limit=1`,{headers,cache:"no-store"});
 if(!response.ok)throw Error("Biblioteca indisponível.");
 const rows=await response.json() as {payload:CampaignState}[];
 if(!Array.isArray(rows)||rows.length>1)throw Error("Biblioteca inconsistente.");
 const previous=rows[0]?.payload??null;
 if(previous&&(previous.companyId!==companyId||!Number.isSafeInteger(previous.revision)||previous.revision<1||!Array.isArray(previous.campaigns)||previous.campaigns.length>CAMPAIGN_LIMIT))throw Error("Biblioteca inconsistente.");
 const state=previous??{companyId,revision:0,campaigns:[]};
 return {db,id,headers,previous,state};
}
export async function GET(request:NextRequest){
 const access=chatAccess(request);
 if(!access?.actor.admin)return reply({error:"Acesso administrativo necessário."},403);
 try{const {state}=await readState(access.companyId);return reply({revision:state.revision,campaigns:state.campaigns});}
 catch{return reply({error:"Não foi possível carregar as campanhas."},503);}
}
export async function POST(request:NextRequest){
 if(request.headers.get("sec-fetch-site")!=="same-origin"||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Origem inválida."},403);
 const access=chatAccess(request);
 if(!access?.actor.admin)return reply({error:"Acesso administrativo necessário."},403);
 try{
  const raw=await request.text();if(Buffer.byteLength(raw)>12000)return reply({error:"Requisição grande demais."},413);
  const {revision,command}=parseCampaignCommand(JSON.parse(raw));
  const {db,id,headers,previous,state}=await readState(access.companyId);
  const conflict=()=>reply({error:"Outro administrador alterou a biblioteca. Atualize antes de continuar."},409);
  if(revision!==state.revision)return conflict();
  let preview;
  if(command.operation==="check_audience"){
   const c=state.campaigns.find(c=>c.id===command.id);
   if(!c||c.status!=="approved"||c.check?.status!=="scheduled"||Date.parse(c.check.scheduledAt)>Date.now())return reply({error:"Conferência ainda não disponível."},409);
   try{preview=await scanMarketingAudience(access.companyId,c.segment);}catch{preview={complete:false,eligible:null};}
  }
  const next=applyCampaignCommand(state,command,access.actor.username,new Date().toISOString(),preview);
  const result=await commitJsonState(databaseFetch,db.url,headers,id,previous,next);
  if(result.conflict)return conflict();
  if(!result.ok)return reply({error:"Não foi possível salvar a campanha."},503);
  return reply({revision:next.revision,campaigns:next.campaigns});
 }catch(e){
  if(e instanceof CampaignError)return reply({error:e.message},e.status);
  if(e instanceof SyntaxError)return reply({error:"Dados inválidos."},400);
  return reply({error:"Não foi possível processar a campanha."},503);
 }
}
