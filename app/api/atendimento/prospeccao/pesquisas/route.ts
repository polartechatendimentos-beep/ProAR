import {NextRequest,NextResponse} from "next/server";
import {chatAccess} from "@/lib/chatdesk-store";
import {sessionFromRequest} from "@/lib/permissions";
import {databaseFetch} from "@/lib/supabase-rest";
import {commitJsonState} from "@/lib/state-commit";
import {readProspectState} from "@/lib/chatdesk-prospect-store";
import {applyProspectCommand,parseProspectCommand,ProspectError} from "@/lib/chatdesk-prospect-plans";
export const runtime="nodejs";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 const access=chatAccess(request);
 if(!access?.actor.admin)return reply({error:"Acesso administrativo necessário."},sessionFromRequest(request)?403:401);
 try{const {state}=await readProspectState(access.companyId);return reply({revision:state.revision,plans:state.plans});}
 catch{return reply({error:"Não foi possível carregar as pesquisas salvas."},503);}
}
export async function POST(request:NextRequest){
 if(request.headers.get("sec-fetch-site")!=="same-origin"||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Origem inválida."},403);
 const access=chatAccess(request);
 if(!access?.actor.admin)return reply({error:"Acesso administrativo necessário."},sessionFromRequest(request)?403:401);
 try{
  const raw=await request.text();if(Buffer.byteLength(raw)>600000)return reply({error:"Pesquisa muito grande."},413);
  const {revision,command}=parseProspectCommand(JSON.parse(raw));
  const {db,id,headers,previous,state}=await readProspectState(access.companyId);
  const conflict=()=>reply({error:"Outro administrador alterou as pesquisas. Atualize a biblioteca antes de salvar novamente."},409);
  if(revision!==state.revision)return conflict();
  const next=applyProspectCommand(state,command,access.actor.username,new Date().toISOString());
  if(Buffer.byteLength(JSON.stringify(next))>3000000)return reply({error:"Limite de armazenamento atingido. Exporte e exclua pesquisas antigas."},413);
  const result=await commitJsonState(databaseFetch,db.url,headers,id,previous,next);
  if(result.conflict)return conflict();
  if(!result.ok)return reply({error:"Não foi possível salvar a pesquisa."},503);
  return reply({revision:next.revision,plans:next.plans});
 }catch(error){
  if(error instanceof ProspectError)return reply({error:error.message},error.status);
  if(error instanceof SyntaxError)return reply({error:"Dados inválidos."},400);
  return reply({error:"Não foi possível processar a pesquisa."},503);
 }
}
