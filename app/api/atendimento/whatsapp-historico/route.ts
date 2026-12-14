import {NextRequest,NextResponse} from "next/server";
import {chatAccess,readChat} from "@/lib/chatdesk-store";
import {canReadChat} from "@/lib/chatdesk-local";
import {assertActiveWhatsAppCompany,evolutionConnection} from "@/lib/evolution-tenant";
import {readWhatsAppHistory,readWhatsAppHistoryFile,whatsAppGroup,whatsAppHistoryPage,whatsAppMessageId,whatsAppPhone,WhatsAppHistoryError} from "@/lib/chatdesk-whatsapp-history";

export const runtime="nodejs";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"};
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
export async function GET(req:NextRequest){
 const access=chatAccess(req);
 if(!access)return reply({error:"Entre na Central para consultar o histórico."},403);
 const query=req.nextUrl.searchParams;
 const phone=query.get("phone")||"",group=query.get("group")||"";
 if(group?(!access.actor.admin||phone||!whatsAppGroup.test(group)):!whatsAppPhone.test(phone))return reply({error:"Conversa indisponível para este perfil."},404);
 try{
  await assertActiveWhatsAppCompany(access.companyId);
  if(!group){
   const chat=await readChat(access.companyId,phone);
   if(!chat||chat.companyId!==access.companyId||chat.phone!==phone||!canReadChat(access.actor,chat))return reply({error:"Conversa indisponível para este perfil."},404);
  }
  const id=query.get("file"),direction=query.get("direction"),page=whatsAppHistoryPage(query.get("page")||"1");
  if(id!==null&&(!whatsAppMessageId.test(id)||(direction!=="in"&&direction!=="out")))return reply({error:"Arquivo inválido."},400);
  if(page===null)return reply({error:"Página inválida."},400);
  const current=Math.floor(Date.now()/1000);
  const snapshotText=query.get("snapshot");
  const snapshot=snapshotText===null?current:Number(snapshotText);
  if(snapshotText!==null&&(!/^\d{10}$/.test(snapshotText)||snapshot>current||current-snapshot>86400))return reply({error:"Atualize o histórico antes de continuar."},400);
  const source=query.get("source")==="alternativo"&&!group?"alternativo":"principal";
  const conn=await evolutionConnection(access.companyId);
  if(!conn)return reply({error:"Conecte o WhatsApp da empresa para consultar as mensagens disponíveis."},409);
  const jid=group||phone+"@s.whatsapp.net";
  if(id!==null&&(direction==="in"||direction==="out")){
   const media=await readWhatsAppHistoryFile(conn.config,jid,id,direction);
   // Stream bounded, validated bytes without writing files to public storage.
   let index=0;
   const data=new ReadableStream<Uint8Array>({pull(controller){
    if(index>=media.bytes.length){controller.close();return;}
    const end=Math.min(index+65536,media.bytes.length);
    controller.enqueue(new Uint8Array(media.bytes.subarray(index,end)));index=end;
   }});
   return new Response(data,{headers:{...headers,"Content-Type":media.mime,"Content-Disposition":'attachment; filename="'+media.filename+'"'}});
  }
  return reply(await readWhatsAppHistory(conn.config,jid,page,snapshot,source));
 }catch(error){
  return error instanceof WhatsAppHistoryError?reply({error:error.message},error.status):reply({error:"Não foi possível consultar o WhatsApp agora. Tente novamente."},503);
 }
}
