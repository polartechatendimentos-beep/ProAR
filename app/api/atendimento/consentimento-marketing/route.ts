import {NextRequest,NextResponse} from "next/server";
import {chatAccess,readChat,changeChat} from "@/lib/chatdesk-store";
import {assertActiveWhatsAppCompany} from "@/lib/evolution-tenant";
import {prospectWhatsAppOrigin} from "@/lib/proar-whatsapp-prospect-origin";
import {originMatchesChat} from "@/lib/whatsapp-account-origin";
import {isWhatsAppMarketingBlocked} from "@/lib/whatsapp-channel-optout";
import {normalizeWhatsAppPhone} from "@/lib/chatdesk-phone";
import {grantMarketingConsent,revokeMarketingConsent,marketingConsentView,MarketingConsentError} from "@/lib/chatdesk-marketing-consent";
export const runtime="nodejs";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
function phone(value:unknown){if(typeof value!=="string"||value.length>32||!/^[+0-9 ()-]+$/.test(value))throw new MarketingConsentError("Informe um telefone brasileiro válido.");try{return normalizeWhatsAppPhone(value);}catch{throw new MarketingConsentError("Informe um telefone brasileiro válido.");}}
export async function GET(request:NextRequest){
 const access=chatAccess(request);if(!access?.actor.admin)return reply({error:"Acesso administrativo necessário."},403);
 try{const number=phone(request.nextUrl.searchParams.get("phone"));await assertActiveWhatsAppCompany(access.companyId);
 const sender=await prospectWhatsAppOrigin(access.companyId);if(!sender)return reply({error:"WhatsApp de prospecção não confirmado."},409);
 const chat=await readChat(access.companyId,number,sender.storageChannel);if(!chat||!originMatchesChat(chat,sender))return reply({error:"Conversa não encontrada na conta de prospecção confirmada."},404);
 const view=marketingConsentView(chat,Date.now());const candidates=view.candidates.filter(candidate=>chat.messages.some(m=>m.id===candidate.id&&m.origin?.accountNumber===sender.accountNumber&&m.origin.instance===sender.instance&&m.origin.channel===sender.channel));
 return reply({...view,candidates,accountNumber:sender.accountNumber});}
 catch(e){return e instanceof MarketingConsentError?reply({error:e.message},e.status):reply({error:"Não foi possível consultar a autorização."},503);}
}
export async function POST(request:NextRequest){
 if(request.headers.get("sec-fetch-site")!=="same-origin"||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Origem inválida."},403);
 const access=chatAccess(request);if(!access?.actor.admin)return reply({error:"Acesso administrativo necessário."},403);
 try{
 const raw=await request.text();if(Buffer.byteLength(raw)>4000)return reply({error:"Requisição grande demais."},413);
 const b=JSON.parse(raw);if(!b||typeof b!=="object"||Array.isArray(b)||Object.keys(b).some(k=>!["phone","revision","operation","messageId","confirmed"].includes(k))||!Number.isSafeInteger(b.revision)||b.revision<0||!["grant","revoke"].includes(b.operation)||b.confirmed!==true)throw new MarketingConsentError("Solicitação inválida.");
 if(b.operation==="grant"&&(typeof b.messageId!=="string"||b.messageId.length<1||b.messageId.length>300)||b.operation==="revoke"&&b.messageId!==undefined)throw new MarketingConsentError("Evidência inválida.");
 const number=phone(b.phone);await assertActiveWhatsAppCompany(access.companyId);
 const sender=await prospectWhatsAppOrigin(access.companyId);if(!sender)throw new MarketingConsentError("WhatsApp de prospecção não confirmado.",409);
 if(b.operation==="grant"&&await isWhatsAppMarketingBlocked(access.companyId,number))throw new MarketingConsentError("Há uma recusa registrada na empresa. Não transfira consentimento entre números.",409);
 const result=await changeChat(access.companyId,number,current=>{
 if(!current||!originMatchesChat(current,sender))throw new MarketingConsentError("Conversa não encontrada na conta de prospecção confirmada.",404);
 if(current.revision!==b.revision)throw new MarketingConsentError("A conversa mudou. Consulte novamente antes de continuar.",409);
 if(b.operation==="grant"&&!current.messages.some(m=>m.direction==="in"&&m.id===b.messageId&&m.origin?.accountNumber===sender.accountNumber&&m.origin.instance===sender.instance&&m.origin.channel===sender.channel))throw new MarketingConsentError("A evidência não pertence ao número de prospecção confirmado.",409);
 const at=new Date().toISOString();
 return b.operation==="grant"?grantMarketingConsent(current,b.messageId,access.actor.username,at):revokeMarketingConsent(current,access.actor.username,at,"manual_revocation");
 },sender.storageChannel);
 if(!result.chat)throw new MarketingConsentError("Conversa não encontrada.",404);
 return reply({...marketingConsentView(result.chat,Date.now()),accountNumber:sender.accountNumber});
 }catch(e){if(e instanceof MarketingConsentError)return reply({error:e.message},e.status);if(e instanceof SyntaxError)return reply({error:"Dados inválidos."},400);return reply({error:"Não foi possível registrar a autorização."},503);}
}
