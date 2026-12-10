import {NextRequest,NextResponse} from "next/server";
import {chatAccess} from "@/lib/chatdesk-store";
import {databaseFetch} from "@/lib/supabase-rest";
import {commitJsonState} from "@/lib/state-commit";
import {applyCampaignCommand,parseCampaignCommand,CampaignError} from "@/lib/chatdesk-campaign-library";
import {readCampaignState} from "@/lib/chatdesk-campaign-store";
import {scanMarketingAudience} from "@/lib/chatdesk-campaign-audience";
export const runtime="nodejs";
export const maxDuration=30;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 const access=chatAccess(request);
 if(!access?.actor.admin)return reply({error:"Acesso administrativo necessário."},403);
 try{const {state}=await readCampaignState(access.companyId);return reply({revision:state.revision,campaigns:state.campaigns});}
 catch{return reply({error:"Não foi possível carregar as campanhas."},503);}
}
export async function POST(request:NextRequest){
 if(request.headers.get("sec-fetch-site")!=="same-origin"||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Origem inválida."},403);
 const access=chatAccess(request);
 if(!access?.actor.admin)return reply({error:"Acesso administrativo necessário."},403);
 try{
  const raw=await request.text();if(Buffer.byteLength(raw)>12000)return reply({error:"Requisição grande demais."},413);
  const {revision,command}=parseCampaignCommand(JSON.parse(raw));
  const {db,id,headers,previous,state}=await readCampaignState(access.companyId);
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
