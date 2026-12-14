export const webmailAttachmentLimit=5_000_000;
const maxParts=40;
type Part={filename?:string;content:Uint8Array};
export type MailAttachment={index:number;name:string;bytes:number;kind:"pdf"|"image"|"file"};
const starts=(data:Uint8Array,signature:number[])=>signature.every((value,i)=>data[i]===value);
export function attachmentMime(data:Uint8Array) {
 if(starts(data,[37,80,68,70,45]))return "application/pdf";
 if(starts(data,[137,80,78,71,13,10,26,10]))return "image/png";
 if(starts(data,[255,216,255]))return "image/jpeg";
 if(starts(data,[71,73,70,56])&&(data[4]===55||data[4]===57)&&data[5]===97)return "image/gif";
 if(starts(data,[82,73,70,70])&&data[8]===87&&data[9]===69&&data[10]===66&&data[11]===80)return "image/webp";
 return "application/octet-stream";
}
export const attachmentIndex=(part:string|null)=>{
 if(part===null||!/^(0|[1-9]\d?)$/.test(part))return null;
 const index=Number(part);return index<maxParts?index:null;
};
const safeName=(name:string|undefined,i:number)=>
 Array.from((name||"").replace(/[\p{Cc}\p{Cf}/\\:"<>|?*\uD800-\uDFFF]/gu,"_").trim().replace(/^\.+/,"")).slice(0,140).join("")||"Anexo-"+(i+1);
export function describeAttachment(part:Part,index:number):MailAttachment {
 const mime=attachmentMime(part.content);
 return {index,name:safeName(part.filename,index),bytes:part.content.byteLength,kind:mime==="application/pdf"?"pdf":mime.startsWith("image/")?"image":"file"};
}
export const webmailAttachmentList=(parts:readonly Part[])=>parts.slice(0,maxParts).map(describeAttachment);
export function attachmentHeaders(part:Part,index:number) {
 const {name,bytes}=describeAttachment(part,index);
 const filenameStar=encodeURIComponent(name).replace(/['()*]/g,c=>"%"+c.charCodeAt(0).toString(16).toUpperCase());
 return {"Content-Type":attachmentMime(part.content),"Content-Length":String(bytes),"Content-Disposition":`attachment; filename="anexo-${index+1}"; filename*=UTF-8''${filenameStar}`,
 "Cache-Control":"private, no-store, max-age=0","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin","Content-Security-Policy":"sandbox; default-src 'none'"};
}
