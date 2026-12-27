import { databaseFetch, masterDatabaseConfig } from "../../../lib/supabase-rest";
import { NextRequest, NextResponse } from "next/server";
import { requirePermission, sessionCompany } from "../../../lib/permissions";
import { npsCategory, npsRecordId, npsSurveyOpen, safeGoogleReviewUrl, validateNpsAnswer } from "../../../lib/service-order-nps";
import { chatSettings } from "../../../lib/chatdesk-store";
import {loadAutonomousState} from "../../../lib/proar-autonomous-store";
import {publicServiceProjection,matchesServiceProjection,serviceTrackingId,validTrackingId,validTrackingToken} from "../../../lib/proar-service-tracking-proof";
import {commitJsonState} from "../../../lib/state-commit";
const config = masterDatabaseConfig;
const headers = (key: string) => ({ apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" });
const privateHeaders = { "Cache-Control": "no-store, max-age=0", "X-Robots-Tag": "noindex, nofollow, noarchive", "Referrer-Policy":"no-referrer" };
const reply=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:privateHeaders});
type Row=Record<string,unknown>;
async function rows(url:string,key:string,query:string){
 const res=await databaseFetch(url+"/rest/v1/proar_state?"+query,{headers:headers(key),cache:"no-store"});
 if(!res.ok)throw Error("Base indisponível.");
 const data=await res.json();if(!Array.isArray(data))throw Error("Base indisponível.");
 return data as {id:string;payload:Row}[];
}
async function findTrackedOrder(url:string,key:string,token:string){
 if(!validTrackingToken(token))return null;
 const matches=await rows(url,key,"id=like.osmap-*&payload->>token=eq."+encodeURIComponent(token)+"&select=id,payload&limit=2");
 const row=matches.length===1?matches[0]:null,p=row?.payload;
 if(!p||p.token!==token||!validTrackingId(p.companyId)||!validTrackingId(p.orderId)||row!.id!==serviceTrackingId(p.companyId,p.orderId))return null;
 const {state}=await loadAutonomousState(p.companyId),projection=publicServiceProjection(state,p.companyId,p.orderId,token);
 if(!projection||!matchesServiceProjection(p,projection))return null;
 const order=state.serviceOrders.find(o=>o.id===projection.orderId);
 const surveyEligible=Boolean(order&&typeof order.clientSignature==="string"&&order.clientSignature.trim()&&typeof order.checkOutAt==="string"&&Number.isFinite(Date.parse(order.checkOutAt))&&Date.parse(order.checkOutAt)<=Date.now());
 return {projection,snapshot:p,surveyEligible};
}
async function readAnswer(url:string,key:string,company:string,order:string){
 const id=npsRecordId(company,order),data=await rows(url,key,"id=eq."+encodeURIComponent(id)+"&select=id,payload&limit=2");
 if(!data.length)return null;
 if(data.length!==1||data[0].id!==id||data[0].payload.companyId!==company||data[0].payload.orderId!==order)throw Error("Avaliação precisa de conferência.");
 return data[0].payload;
}
async function googleReviewUrl(companyId:string){
 try{return safeGoogleReviewUrl((await chatSettings(companyId)).profile?.googleReviewUrl);}catch{return "";}
}
export async function GET(request:NextRequest){
 const token=request.nextUrl.searchParams.get("token")?.trim();if(!validTrackingToken(token))return reply({error:"Link de acompanhamento inválido."},400);
 const {url,key}=config();if(!url||!key)return reply({error:"Base de dados indisponível."},503);
 try{
  const found=await findTrackedOrder(url,key,token);if(!found)return reply({error:"Link não localizado, desativado ou desatualizado."},404);
  const {projection:p,snapshot}=found,open=npsSurveyOpen(p)&&found.surveyEligible,answer=open?await readAnswer(url,key,p.companyId,p.orderId):null;
  const {token:_token,companyId:_companyId,npsEnabled:_nps,...visible}=p;void _token;void _companyId;void _nps;
  return reply({order:{...visible,updatedAt:typeof snapshot.updatedAt==="string"?snapshot.updatedAt:""},survey:{available:open,answered:Boolean(answer),googleReviewUrl:answer?await googleReviewUrl(p.companyId):""}});
 }catch{return reply({error:"Não foi possível carregar o acompanhamento."},503);}
}
export async function POST(request:NextRequest){
 const {url,key}=config();if(!url||!key)return reply({error:"Base de dados indisponível."},503);
 let body:Row;try{body=await request.json() as Row;}catch{return reply({error:"Resposta inválida."},400);}
 const token=body?.token;if(!validTrackingToken(token))return reply({error:"Link de acompanhamento inválido."},400);
 let answer:{score:number;comment:string};try{answer=validateNpsAnswer(body);}catch(reason){return reply({error:reason instanceof Error?reason.message:"Resposta inválida."},400);}
 try{
  const found=await findTrackedOrder(url,key,token);if(!found)return reply({error:"Link não localizado, desativado ou desatualizado."},404);
  const p=found.projection;if(!npsSurveyOpen(p)||!found.surveyEligible)return reply({error:"A pesquisa desta OS não está disponível."},409);
  if(await readAnswer(url,key,p.companyId,p.orderId))return reply({error:"Esta OS já foi avaliada. Obrigado!"},409);
  const fresh=await findTrackedOrder(url,key,token);if(!fresh||!matchesServiceProjection(fresh.snapshot,p)||!npsSurveyOpen(fresh.projection)||!fresh.surveyEligible)return reply({error:"A OS mudou. Atualize antes de responder."},409);
  const answeredAt=new Date().toISOString(),payload={companyId:p.companyId,orderId:p.orderId,client:p.client,service:p.service,score:answer.score,comment:answer.comment,category:npsCategory(answer.score),answeredAt};
  const save=await databaseFetch(url+"/rest/v1/proar_state",{method:"POST",headers:{...headers(key),Prefer:"return=minimal"},body:JSON.stringify({id:npsRecordId(p.companyId,p.orderId),payload,updated_at:answeredAt})});
  if(save.status===409)return reply({error:"Esta OS já foi avaliada. Obrigado!"},409);
  if(!save.ok)return reply({error:"Não foi possível registrar agora. Tente novamente."},502);
  return reply({saved:true,googleReviewUrl:await googleReviewUrl(p.companyId)});
 }catch{return reply({error:"Não foi possível confirmar a avaliação."},503);}
}
/** Only an already saved OS may publish its exact current public projection.
 * Incoming prices, notes, status and token rotation are not trusted. */
export async function PUT(request:NextRequest){
 const auth=requirePermission(request,"os.editar");if(!auth.ok)return reply({error:auth.error},auth.status);
 if(Array.isArray(auth.session.entitledModules)&&!auth.session.entitledModules.includes("Ordens de serviço"))return reply({error:"Sem acesso ao acompanhamento."},403);
 const {url,key}=config();if(!url||!key)return reply({error:"Base de dados indisponível."},503);
 const body=await request.json().catch(()=>null);if(!body||!validTrackingId(body.orderId)||!validTrackingToken(body.token))return reply({error:"OS ou link inválido."},422);
 const scope=sessionCompany(auth.session,body.companyId);if(!scope.ok)return reply({error:scope.error},scope.status);
 try{
  const company=scope.companyId,id=serviceTrackingId(company,body.orderId),storage=await loadAutonomousState(company),p=publicServiceProjection(storage.state,company,body.orderId,body.token);
  if(!p)return reply({error:"Salve a OS e confirme seu link antes de publicar."},409);
  const old=await rows(url,key,"id=eq."+encodeURIComponent(id)+"&select=id,payload&limit=2");if(old.length>1||old[0]&&(old[0].id!==id||old[0].payload.companyId!==company||old[0].payload.orderId!==body.orderId))return reply({error:"Vínculo público inválido."},409);
  const duplicates=await rows(url,key,"id=like.osmap-*&payload->>token=eq."+encodeURIComponent(body.token)+"&select=id,payload&limit=2");
  if(duplicates.some(row=>row.id!==id)||duplicates.length>1)return reply({error:"Link de acompanhamento duplicado."},409);
  const fresh=await loadAutonomousState(company);if(fresh.state._revision!==storage.state._revision||!publicServiceProjection(fresh.state,company,body.orderId,body.token))return reply({error:"A OS mudou antes de publicar."},409);
  const oldRevision=old[0]?.payload.revision;
  if(oldRevision!==undefined&&(!Number.isSafeInteger(oldRevision)||Number(oldRevision)<1))return reply({error:"Revisão do acompanhamento inválida."},409);
  const payload={...p,revision:Number(oldRevision??0)+1,updatedAt:new Date().toISOString()},saved=await commitJsonState(databaseFetch,url,headers(key),id,old[0]?.payload??null,payload);
  return saved.ok?reply({saved:true,token:p.token}):reply({error:"Não foi possível confirmar o acompanhamento público."},saved.conflict?409:503);
 }catch{return reply({error:"Não foi possível publicar o acompanhamento."},503);}
}
