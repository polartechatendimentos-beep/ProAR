import {NextRequest,NextResponse} from "next/server";
import {chatAccess,readChat} from "@/lib/chatdesk-store";
import {prospectWhatsAppOrigin} from "@/lib/proar-whatsapp-prospect-origin";
import {readProspectState} from "@/lib/chatdesk-prospect-store";
import {prospectFolderOutcome,prospectFolderOutcomeCounts} from "@/lib/chatdesk-prospect-folder-outcomes";
export const runtime="nodejs";
export const maxDuration=30;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const PAGE_SIZE=25;
export async function GET(request:NextRequest){
 const access=chatAccess(request);
 if(!access?.actor.admin)return reply({error:"Acesso administrativo necessário."},403);
 const id=request.nextUrl.searchParams.get("id")||"",offset=Number(request.nextUrl.searchParams.get("offset")||"0");
 if(!/^[a-f0-9-]{36}$/i.test(id)||!Number.isSafeInteger(offset)||offset<0||offset>500||offset%PAGE_SIZE!==0)return reply({error:"Pesquisa ou página inválida."},400);
 try{
  const sender=await prospectWhatsAppOrigin(access.companyId);if(!sender)return reply({error:"WhatsApp de prospecção não confirmado. Histórico de outros números não será misturado."},409);
  const {state}=await readProspectState(access.companyId),plan=state.plans.find(p=>p.id===id);
  if(!plan)return reply({error:"Pesquisa não encontrada."},404);
  const leads=plan.leads.slice(offset,offset+PAGE_SIZE);
  const phones=[...new Set(leads.flatMap(l=>l.contact?.phone&&/^55[1-9]\d{9,10}$/.test(l.contact.phone)?[l.contact.phone]:[]))];
  const chats=new Map<string,Awaited<ReturnType<typeof readChat>>>(),unavailable=new Set<string>();
  for(let i=0;i<phones.length;i+=5)await Promise.all(phones.slice(i,i+5).map(async phone=>{try{chats.set(phone,await readChat(access.companyId,phone,sender.storageChannel));}catch{unavailable.add(phone);}}));
  const rows=leads.map(lead=>prospectFolderOutcome(access.companyId,plan,lead,chats.get(lead.contact?.phone||"")||null,unavailable.has(lead.contact?.phone||""),sender.channel,sender.accountNumber));
  return reply({rows,counts:prospectFolderOutcomeCounts(rows),total:plan.leads.length,offset,pageSize:PAGE_SIZE,hasMore:offset+PAGE_SIZE<plan.leads.length,checkedAt:new Date().toISOString(),revision:state.revision,mode:"read-only"});
 }catch{return reply({error:"Não foi possível consultar o histórico dos folders."},503);}
}
