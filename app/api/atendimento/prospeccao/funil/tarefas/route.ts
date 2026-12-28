import {NextRequest,NextResponse} from "next/server";
import {chatAccess} from "@/lib/chatdesk-store";
import {databaseFetch} from "@/lib/supabase-rest";
import {commitJsonState} from "@/lib/state-commit";
import {readProspectState} from "@/lib/chatdesk-prospect-store";
import {pipelineTaskSuggestions,parsePipelineTaskBatch,applyPipelineTaskBatch,PipelineError} from "@/lib/chatdesk-prospect-pipeline";
import {readAuthBody,AuthRequestError} from "@/lib/auth-request-security";
export const runtime="nodejs";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
export async function GET(request:NextRequest){
 const access=chatAccess(request);
 if(!access?.actor.admin)return reply({error:"Acesso administrativo necessário."},403);
 try{const {state}=await readProspectState(access.companyId);return reply(pipelineTaskSuggestions(state,today()));}
 catch{return reply({error:"Simulação de tarefas indisponível."},503);}
}
export async function POST(request:NextRequest){
 if(request.headers.get("sec-fetch-site")!=="same-origin"||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Origem inválida."},403);
 const access=chatAccess(request);
 if(!access?.actor.admin)return reply({error:"Acesso administrativo necessário."},403);
 try{
  const cmd=parsePipelineTaskBatch(await readAuthBody(request));
  const {db,id,headers,previous,state}=await readProspectState(access.companyId),reference=today();
  const next=applyPipelineTaskBatch(state,cmd,access.actor.username,new Date().toISOString(),reference);
  if(Buffer.byteLength(JSON.stringify(next))>3000000)return reply({error:"Limite de armazenamento atingido; nenhuma tarefa foi criada."},413);
  const result=await commitJsonState(databaseFetch,db.url,headers,id,previous,next);
  if(result.conflict)return reply({error:"A carteira foi alterada por outro operador. Atualize a simulação."},409);
  if(!result.ok)return reply({error:"Não foi possível confirmar a gravação. Atualize a simulação antes de tentar novamente."},503);
  return reply({...pipelineTaskSuggestions(next,reference),created:cmd.items.length});
 }catch(e){if(e instanceof PipelineError||e instanceof AuthRequestError)return reply({error:e.message},e.status);return reply({error:"Não foi possível confirmar a gravação. Atualize a simulação."},503);}
}
