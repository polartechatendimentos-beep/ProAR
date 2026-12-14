import {NextRequest,NextResponse} from "next/server";
import {chatAccess,changeChat} from "../../../../lib/chatdesk-store";
import {applyChatCommand} from "../../../../lib/chatdesk-local";
import {completeChatSend} from "../../../../lib/chatdesk-delivery";
import {assertActiveWhatsAppCompany,evolutionConnection} from "../../../../lib/evolution-tenant";
import {evolutionRequestWithConfig} from "../../../../lib/proar-evolution";
import {matchesWhatsAppImage,maxWhatsAppImageBytes,whatsAppMediaCaption} from "../../../../lib/chatdesk-whatsapp-image";
const types:Record<string,"foto"|"áudio"|"vídeo">={"image/jpeg":"foto","image/png":"foto","audio/mpeg":"áudio","audio/ogg":"áudio","audio/webm":"áudio","audio/mp4":"áudio","video/mp4":"vídeo"};
const reply=(message:string,status:number)=>NextResponse.json({message},{status,headers:{"Cache-Control":"private,no-store"}});
export async function POST(req:NextRequest){
  const access=chatAccess(req);
  if(!access||req.headers.get("sec-fetch-site")!=="same-origin"||req.headers.get("origin")!==req.nextUrl.origin)return reply("Acesso negado.",403);
  const len=Number(req.headers.get("content-length"));
  if(!len||len>4200000)return reply("Selecione um arquivo de até 4 MB.",413);
  try{
    const data=await req.formData(),file=data.get("file"),phone=String(data.get("phone")),requestId=String(data.get("requestId"));
    if(!(file instanceof File)||!file.size||file.size>maxWhatsAppImageBytes||!Object.hasOwn(types,file.type)||!/^\d{10,15}$/.test(phone))return reply("Arquivo ou conversa inválida.",400);
    const isImage=types[file.type]==="foto";
    let caption:string;
    try{caption=whatsAppMediaCaption(data.get("caption"),isImage);}catch(error){return reply((error as Error).message,400);}
    if(isImage&&!matchesWhatsAppImage(file.type,new Uint8Array(await file.slice(0,8).arrayBuffer())))return reply("Arquivo JPG ou PNG inválido.",400);
    await assertActiveWhatsAppCompany(access.companyId);
    const conn=await evolutionConnection(access.companyId);
    if(!conn)return reply("Conecte o WhatsApp.",409);
    const kind=types[file.type],name=file.name.replace(/[\\/\p{C}]/gu,"").slice(-120)||kind;
    const saved=await changeChat(access.companyId,phone,chat=>{
      if(!chat)throw Error();
      const result=applyChatCommand(chat,access.actor,{action:"send",requestId,text:kind+" · "+name+(caption?"\n"+caption:"")},new Date().toISOString());
      if(result.replay)return null;
      const message=result.chat.messages.find(m=>m.id===requestId)!;
      message.mediaKind=kind;message.mediaFileName=name;
      return result.chat;
    });
    if(!saved.changed)return reply("Solicitação já registrada. Confira o histórico.",200);
    let id:string|undefined;
    try{
      const media=Buffer.from(await file.arrayBuffer()).toString("base64");
      const response=await evolutionRequestWithConfig(conn.config,kind==="áudio"?"message/sendWhatsAppAudio":"message/sendMedia",kind==="áudio"?{number:phone,audio:media}:{number:phone,media,mediatype:kind==="foto"?"image":"video",mimetype:file.type,fileName:name,...(caption?{caption}:{})});
      if(typeof response?.key?.id==="string"&&response.key.id.trim())id=response.key.id;
    }catch{}
    await changeChat(access.companyId,phone,chat=>completeChatSend(chat,requestId,id?"accepted":"unknown",id));
    return reply(id?"Arquivo aceito pelo WhatsApp.":"Envio sem confirmação. Confira o histórico.",id?200:502);
  }catch{return reply("Não foi possível confirmar o envio. Confira a conversa e suas permissões.",409);}
}
