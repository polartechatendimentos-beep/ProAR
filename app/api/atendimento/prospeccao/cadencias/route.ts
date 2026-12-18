import {createHash} from "node:crypto";
import {NextRequest,NextResponse} from "next/server";
import {chatAccess,chatDb} from "@/lib/chatdesk-store";
import {databaseFetch} from "@/lib/supabase-rest";
import {tenantHeaders} from "@/lib/tenant-rest";
import {commitJsonState} from "@/lib/state-commit";
import {applyCadenceCommand,CadenceError,parseCadenceCommand,validCadenceState,type CadenceState} from "@/lib/chatdesk-prospect-cadence";
export const runtime="nodejs";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function read(companyId:string){
 const db=await chatDb(companyId);
 const id="chatdesk-prospect-cadences:"+createHash("sha256").update(companyId).digest("hex");
 const headers=tenantHeaders(db.key);
 const result=await databaseFetch(db.url+"/rest/v1/proar_state?select=payload&id=eq."+encodeURIComponent(id)+"&limit=1",{headers,cache:"no-store"});
 if(!result.ok)throw Error("Cadências indisponíveis.");
 const rows=await result.json() as {payload:unknown}[];
 if(!Array.isArray(rows)||rows.length>1)throw Error("Estado inconsistente.");
 const previous=rows[0]?.payload??null;
 if(previous!==null&&!validCadenceState(previous,companyId))throw Error("Estado inconsistente.");
 const state:CadenceState=previous??{companyId,revision:0,cadences:[]};
 return {db,id,headers,previous,state};
}
export async function GET(request:NextRequest){
 const access=chatAccess(request);
 if(!access?.actor.admin)return reply({error:"Acesso administrativo necessário."},403);
 try{
  const {state}=await read(access.companyId);
  return reply({revision:state.revision,cadences:state.cadences,mode:"planning-only"});
 }catch{return reply({error:"Não foi possível consultar as cadências."},503);}
}
export async function POST(request:NextRequest){
 if(request.headers.get("sec-fetch-site")!=="same-origin"||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Origem inválida."},403);
 const access=chatAccess(request);
 if(!access?.actor.admin)return reply({error:"Acesso administrativo necessário."},403);
 try{
  const raw=await request.text();
  if(Buffer.byteLength(raw)>100_000)return reply({error:"Cadência muito grande."},413);
  const command=parseCadenceCommand(JSON.parse(raw));
  const {db,id,headers,previous,state}=await read(access.companyId);
  const next=applyCadenceCommand(state,command,new Date().toISOString());
  const conflict=()=>reply({error:"Outra edição foi salva. Atualize a lista antes de confirmar esta cadência."},409);
  if(!next)return conflict();
  // A separate planning key is never read by delivery engines or their cron jobs.
  const result=await commitJsonState(databaseFetch,db.url,headers,id,previous,next);
  if(result.conflict)return conflict();
  if(!result.ok)return reply({error:"Não foi possível salvar a cadência."},503);
  return reply({revision:next.revision,cadences:next.cadences,mode:"planning-only"});
 }catch(error){
  if(error instanceof CadenceError||error instanceof SyntaxError)return reply({error:error instanceof CadenceError?error.message:"Dados inválidos."},400);
  return reply({error:"Não foi possível salvar a cadência."},503);
 }
}
