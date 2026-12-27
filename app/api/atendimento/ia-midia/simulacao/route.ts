import {NextRequest,NextResponse} from "next/server";
import {chatAccess} from "@/lib/chatdesk-store";
import {assertActiveWhatsAppCompany} from "@/lib/evolution-tenant";
import {readStoredOpenAiIntegration,getOpenAiCredential} from "@/lib/openai-credential";
import {mediaSmokeAllowed,runMediaSmoke,type MediaSmokeKind} from "@/lib/proar-media-smoke";
export const runtime="nodejs";
export const maxDuration=40;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:NextRequest){
 // No production access, even with a valid tenant session or enabled media.
 if(process.env.VERCEL_ENV!=="preview")return reply({error:"Teste de mídia disponível apenas na homologação."},404);
 const a=chatAccess(request);
 if(!a?.actor.admin||!a.actor.canWrite)return reply({error:"Acesso restrito à administração."},403);
 let b:Record<string,unknown>;
 try{
  const raw=await request.text();if(raw.length>500)throw Error();const parsed=JSON.parse(raw);
  if(!parsed||typeof parsed!=="object"||Array.isArray(parsed)||Object.keys(parsed).some(k=>!["kind","confirmed"].includes(k)))throw Error();b=parsed;
 }catch{return reply({error:"Selecione somente uma amostra fictícia."},422);}
 if(!mediaSmokeAllowed({environment:process.env.VERCEL_ENV,admin:a.actor.admin,canWrite:a.actor.canWrite,companyId:a.companyId,header:request.headers.get("X-Proar-Company-ID"),origin:request.headers.get("origin"),expectedOrigin:request.nextUrl.origin,fetchSite:request.headers.get("sec-fetch-site"),confirmed:b.confirmed===true,kind:b.kind}))return reply({error:"Teste não autorizado."},403);
 try{
  await assertActiveWhatsAppCompany(a.companyId);
  const stored=await readStoredOpenAiIntegration(a.companyId);
  if(!stored?.enabled||stored.validation_status!=="valid"||stored.validation_source!=="company"||!stored.encrypted_api_key)return reply({error:"A credencial própria da empresa precisa estar validada."},409);
  const credential=await getOpenAiCredential(a.companyId);
  if(!credential||credential.source!=="company")return reply({error:"A credencial própria da empresa não está disponível."},409);
  const result=await runMediaSmoke(b.kind as MediaSmokeKind,credential);
  return reply({result,notice:"Amostra fictícia. Não acessou clientes, conversas ou ERP; não enviou WhatsApp nem ativou automações."});
 }catch{return reply({error:"Teste de mídia indisponível."},503);}
}
