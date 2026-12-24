import {matchesWhatsAppImage,maxWhatsAppImageBytes,maxWhatsAppCaption} from "./chatdesk-whatsapp-image.ts";
export type WhatsAppMediaKind="foto"|"áudio"|"vídeo"|"documento";
export const whatsAppMediaTypes:Record<string,WhatsAppMediaKind>={
 "image/jpeg":"foto","image/png":"foto","audio/mpeg":"áudio","audio/ogg":"áudio","audio/webm":"áudio","audio/mp4":"áudio","video/mp4":"vídeo","application/pdf":"documento"
};
export const whatsAppMediaAccept=Object.keys(whatsAppMediaTypes).join(",");
export function detectWhatsAppMedia(mime:string,header:Uint8Array,size:number){
 if(!Object.hasOwn(whatsAppMediaTypes,mime)||!Number.isInteger(size)||size<12||size>maxWhatsAppImageBytes)return null;
 const ascii=(start:number,end:number)=>String.fromCharCode(...header.slice(start,end));
 const kind=whatsAppMediaTypes[mime];
 const valid=kind==="foto"?matchesWhatsAppImage(mime,header):
 mime==="application/pdf"?ascii(0,5)==="%PDF-":
 mime==="audio/ogg"?ascii(0,4)==="OggS":
 mime==="audio/webm"?[26,69,223,163].every((n,i)=>header[i]===n):
 mime==="audio/mpeg"?ascii(0,3)==="ID3"||(header[0]===255&&(header[1]&224)===224):
 mime==="audio/mp4"||mime==="video/mp4"?ascii(4,8)==="ftyp":false;
 return valid?kind:null;
}
export function mediaCaption(raw:unknown,kind:WhatsAppMediaKind){
 if(raw===null||raw===undefined||raw==="")return "";
 if(typeof raw!=="string"||kind==="áudio"||raw.trim().length>maxWhatsAppCaption)throw new Error("Legenda de até 1.024 caracteres, exceto para áudio.");
 return raw.trim();
}
export function safeMediaFilename(name:string,kind:WhatsAppMediaKind){
 return name.replace(/[\\/\p{C}]/gu,"").slice(-120)||kind;
}
export function whatsAppMediaPayload(phone:string,kind:WhatsAppMediaKind,mime:string,base64:string,name:string,caption:string){
 if(!/^[1-9]\d{9,14}$/.test(phone))throw new Error("Telefone inválido.");
 if(kind==="áudio")return {path:"message/sendWhatsAppAudio",body:{number:phone,audio:base64}};
 return {path:"message/sendMedia",body:{number:phone,media:base64,mediatype:kind==="foto"?"image":kind==="vídeo"?"video":"document",mimetype:mime,fileName:name,...(caption?{caption}:{})}};
}
