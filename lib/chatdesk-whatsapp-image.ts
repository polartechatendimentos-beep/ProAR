export const maxWhatsAppImageBytes = 4_000_000;
export const maxWhatsAppCaption = 1024;
export const whatsappImageAccept = "image/png,image/jpeg";
export function matchesWhatsAppImage(mime:string,header:Uint8Array) {
  if(mime==="image/png")return [137,80,78,71,13,10,26,10].every((n,i)=>header[i]===n);
  if(mime==="image/jpeg")return header[0]===255&&header[1]===216&&header[2]===255;
  return false;
}
export function whatsAppMediaCaption(raw:unknown,isImage:boolean) {
  if(raw===null||raw===undefined||raw==="")return "";
  if(typeof raw!=="string"||!isImage||raw.trim().length>maxWhatsAppCaption)throw new Error("A legenda é opcional para imagens e aceita até 1.024 caracteres.");
  return raw.trim();
}
