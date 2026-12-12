import {createHash} from "node:crypto";
import {NextRequest,NextResponse} from "next/server";
import {chatAccess,changeChat} from "../../../../lib/chatdesk-store";
import {applyChatCommand} from "../../../../lib/chatdesk-local";
import {completeChatSend} from "../../../../lib/chatdesk-delivery";
import {assertActiveWhatsAppCompany,evolutionConnection} from "../../../../lib/evolution-tenant";
import {evolutionRequestWithConfig} from "../../../../lib/proar-evolution";
const types:Record<string,"foto"|"áudio"|"vídeo"|"documento">={"application/pdf":"documento","image/jpeg":"foto","image/png":"foto","audio/mpeg":"áudio","audio/ogg":"áudio","audio/webm":"áudio","audio/mp4":"áudio","video/mp4":"vídeo"};
const reply=(message:string,status:number,accepted=false)=>NextResponse.json({message,accepted},{status,headers:{"Cache-Control":"private,no-store"}});
export async function POST(req:NextRequest){
  const access=chatAccess(req);
  if(!access||req.headers.get("sec-fetch-site")!=="same-origin"||req.headers.get("origin")!==req.nextUrl.origin)return reply("Acesso negado.",403);
  const len=Number(req.headers.get("content-length"));
  if(!len||len>4200000)return reply("Selecione um arquivo de até 4 MB.",413);
  try{
    const data=await req.formData(),file=data.get("file"),phone=String(data.get("phone")),requestId=String(data.get("requestId"));
    if(!(file instanceof File)||!file.size||file.size>4000000||!Object.hasOwn(types,file.type)||!/^\d{10,15}$/.test(phone))return reply("Arquivo ou conversa inválida.",400);
    if(file.type === "application/pdf" && await file.slice(0,5).text() !== "%PDF-") return reply("O conteúdo do arquivo não corresponde a um PDF.",400);
    await assertActiveWhatsAppCompany(access.companyId);
    const conn=await evolutionConnection(access.companyId);
    if(!conn)return reply("Conecte o WhatsApp.",409);
    const kind=types[file.type],name=file.name.replace(/[\\/\p{C}]/gu,"").slice(-120)||kind;
    const bytes=Buffer.from(await file.arrayBuffer());
    const fingerprint=createHash("sha256").update(file.type).update("\0").update(bytes).digest("hex");
    const saved=await changeChat(access.companyId,phone,chat=>{
      if(!chat)throw Error();
      const result=applyChatCommand(chat,access.actor,{action:"send",requestId,text:kind+" · "+name},new Date().toISOString());
      if(result.replay)return null;
      const message=result.chat.messages.find(m=>m.id===requestId)!;
      message.mediaFingerprint=fingerprint;message.mediaKind=kind;message.mediaFileName=name;
      return result.chat;
    });
    if(!saved.changed){
      const previous=saved.chat?.messages.find(message=>message.id===requestId&&message.direction==="out"&&message.mediaKind===kind&&message.mediaFileName===name);
      if(previous && previous.mediaFingerprint!==fingerprint){
        return reply(previous.mediaFingerprint?"Esta solicitação pertence a outro arquivo. Confira a versão na conversa.":"O histórico antigo não permite confirmar esta versão do arquivo.",409);
      }
      const accepted=Boolean(previous?.providerMessageId&&previous.status==="accepted"&&previous.deliveryStatus!=="failed");
      return accepted
        ? reply("Arquivo já aceito pelo WhatsApp.",200,true)
        : reply("Solicitação já registrada. Confira o histórico.",409);
    }
    let id:string|undefined;
    try{
      const media=bytes.toString("base64");
      const response=await evolutionRequestWithConfig(conn.config,kind==="áudio"?"message/sendWhatsAppAudio":"message/sendMedia",kind==="áudio"?{number:phone,audio:media}:{number:phone,media,mediatype:kind==="documento"?"document":kind==="foto"?"image":"video",mimetype:file.type,fileName:name});
      if(typeof response?.key?.id==="string"&&response.key.id.trim())id=response.key.id;
    }catch{}
    const completed=await changeChat(access.companyId,phone,chat=>completeChatSend(chat,requestId,id?"accepted":"unknown",id));
    const accepted=Boolean(id&&completed.changed&&completed.chat?.messages.find(message=>message.id===requestId&&message.deliveryStatus!=="failed"));
    return reply(accepted?"Arquivo aceito pelo WhatsApp.":"Envio sem confirmação. Confira o histórico.",accepted?200:502,accepted);
  }catch{return reply("Não foi possível confirmar o envio. Confira a conversa e suas permissões.",409);}
}
