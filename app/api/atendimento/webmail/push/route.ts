import {NextRequest,NextResponse} from "next/server";
import {chatAccess} from "@/lib/chatdesk-store";
import {readAuthBody,AuthRequestError,assertAuthOrigin} from "@/lib/auth-request-security";
import {pushConfig,pushCompany,pushOperatorAllowed,inboxPushStatus,registerInboxPush,revokeInboxPushDevice,revokeInboxPushByKey,testInboxPush,InboxPushRegistrationError} from "@/lib/chatdesk-inbox-push-store";
export const runtime="nodejs";
export const maxDuration=60;
const reply=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{"Cache-Control":"private, no-store"}});
function scope(request:NextRequest){
 const a=chatAccess(request),config=pushConfig();
 return a?.actor.admin&&a.companyId===pushCompany()&&config&&pushOperatorAllowed(a.actor.username)?{a,config}:null;
}
function sessionUntil(request:NextRequest){
 const parts=(request.cookies.get("proar_session")?.value||"").split(".");
 // chatAccess has already authenticated the token, including its expiration.
 if(parts.length===3&&parts[0]==="v2")return Number(JSON.parse(Buffer.from(parts[1],"base64url").toString()).exp)*1000;
 if(parts.length===3)return Number(parts[1])*1000;
 return 0;
}
export async function GET(request:NextRequest){
 const a=chatAccess(request);if(!a?.actor.admin)return reply({enabled:false,reason:"admin_required"});
 if(a.companyId!==pushCompany())return reply({enabled:false,reason:"company_not_enabled"});
 if(!pushConfig())return reply({enabled:false,reason:"server_unavailable"});
 const s=scope(request);if(!s)return reply({enabled:false,reason:"operator_not_enabled"});
 try{const key=request.nextUrl.searchParams.get("deviceKey");if(key!==null&&key!=="none"&&!/^[a-f0-9]{64}$/.test(key))return reply({error:"Aparelho inválido."},400);return reply({enabled:true,publicKey:s.config!.publicKey,...await inboxPushStatus(s.a.companyId,s.a.actor.username,key??undefined)});}
 catch{return reply({error:"Consulta indisponível."},503);}
}
export async function POST(request:NextRequest){
 try{
  assertAuthOrigin(request);
  if(request.headers.get("sec-fetch-site")!=="same-origin"||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Origem inválida."},403);
  const s=scope(request);if(!s)return reply({error:"Piloto indisponível para este operador."},403);
  const body=await readAuthBody(request);
  if(body.action==="test"){
   const result=await testInboxPush(s.a.companyId,s.a.actor.username,body.endpoint);
   return reply({result},result==="accepted"?200:result==="rate_limited"?429:result==="failed"?502:409);
  }
  if(body.action==="revoke_device")return reply(await revokeInboxPushByKey(s.a.companyId,s.a.actor.username,body.deviceKey,body.leaseVersion));
  if(body.action==="disable"){if(typeof body.endpoint!=="string")return reply({error:"Informe a inscrição deste aparelho para desativar."},400);return reply(await revokeInboxPushDevice(s.a.companyId,s.a.actor.username,body.endpoint));}
  if(body.action!=="enable"||typeof body.includeMail!=="boolean"||typeof body.showDetails!=="boolean"||(body.includeAgenda!==undefined&&typeof body.includeAgenda!=="boolean")||body.consent!==true)return reply({error:"Confirme os canais e a autorização de notificações."},400);
  return reply(await registerInboxPush(s.a.companyId,s.a.actor.username,body.endpoint,request.cookies.getAll(),body.includeMail,sessionUntil(request),body.keys,body.showDetails,body.registrationId,body.includeAgenda===true,body.durationHours,body.deviceLabel,body.includeWhatsApp,body.agendaCategories));
 }catch(e){if(e instanceof InboxPushRegistrationError){console.warn("chatdesk-push: registration_failed",e.code);return reply({error:e.message,code:e.code},e.status);}return reply({error:e instanceof AuthRequestError?e.message:"Não foi possível habilitar notificações. Consulte novamente o estado da inscrição."},e instanceof AuthRequestError?e.status:409);}
}
