import {NextRequest,NextResponse} from "next/server";
import {createHash} from "node:crypto";
import {chatAccess,chatDb} from "@/lib/chatdesk-store";
import {databaseFetch} from "@/lib/supabase-rest";
import {tenantHeaders} from "@/lib/tenant-rest";
import {commitJsonState} from "@/lib/state-commit";
import {isAvailability,mergePresence,visiblePresence,type Presence} from "@/lib/chatdesk-team-presence";
export const runtime="nodejs";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const hash=(value:string)=>createHash("sha256").update(value).digest("hex");
type Stored={companyId:string;revision:number;entries:Presence[]};
async function state(companyId:string){
 const db=await chatDb(companyId),id="chatdesk-presence:"+hash(companyId),headers=tenantHeaders(db.key);
 const res=await databaseFetch(db.url+"/rest/v1/proar_state?select=payload&id=eq."+encodeURIComponent(id)+"&limit=1",{headers,cache:"no-store"});
 if(!res.ok)throw Error("Presença indisponível.");
 const rows=await res.json(),previous=rows[0]?.payload as Stored|undefined;
 if(previous&&(previous.companyId!==companyId||!Number.isSafeInteger(previous.revision)||!Array.isArray(previous.entries)||previous.entries.some(e=>!e||typeof e.operatorKey!=="string"||typeof e.displayName!=="string"||!Array.isArray(e.sectors)||!isAvailability(e.status)||!Number.isFinite(e.at))))throw Error("Presença inválida.");
 return {db,id,headers,previous};
}
function member(access:NonNullable<ReturnType<typeof chatAccess>>){
 return {operatorKey:hash(access.companyId+":"+access.actor.username),admin:access.actor.admin,sectors:access.actor.sectors};
}
export async function GET(request:NextRequest){
 const access=chatAccess(request);if(!access)return reply({error:"Acesso negado."},403);
 try{const {previous}=await state(access.companyId);return reply({team:visiblePresence(previous?.entries||[],Date.now(),member(access)),self:member(access).operatorKey});}catch{return reply({error:"Presença indisponível."},503);}
}
export async function POST(request:NextRequest){
 const access=chatAccess(request);if(!access||request.headers.get("sec-fetch-site")!=="same-origin"||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Acesso negado."},403);
 try{
  const raw=await request.text();if(raw.length>160)return reply({error:"Solicitação inválida."},400);
  const body=JSON.parse(raw);if(!isAvailability(body?.status))return reply({error:"Estado inválido."},400);
  const viewer=member(access);
  for(let attempt=0;attempt<2;attempt++){
   const {db,id,headers,previous}=await state(access.companyId),now=Date.now();
   const current:Presence={operatorKey:viewer.operatorKey,displayName:access.actor.displayName,sectors:access.actor.sectors,status:body.status,at:now};
   const entries=mergePresence(previous?.entries||[],current,now);
   const next={companyId:access.companyId,revision:(previous?.revision||0)+1,entries};
   const result=await commitJsonState(databaseFetch,db.url,headers,id,previous||null,next);
   if(result.ok)return reply({team:visiblePresence(entries,now,viewer),self:viewer.operatorKey});
  }
  return reply({error:"Presença atualizada por outro atendente. Tente novamente."},409);
 }catch{return reply({error:"Presença indisponível."},503);}
}
