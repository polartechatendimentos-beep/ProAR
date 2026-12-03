import {normalizeWhatsAppPhone} from "./chatdesk-phone.ts";

const streets=/\b(rua|avenida|av|alameda|travessa|tv|estrada|rodovia|rod|praca|largo|via|viela)\b/i;
export function agendaRouteUrl(value:unknown){
 const address=String(value??"").trim();
 const plain=address.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\b\d{5}-?\d{3}\b/g,"");
 if(!streets.test(plain)||!/(?:\b(?:km|numero|n)\s*\.?\s*\d{1,6}[a-z]?\b|[a-z]\s+[0-9]{1,6}[a-z]?\s*(?:$|[,;\-])|[,;]\s*\d{1,6}[a-z]?\b)/.test(plain)||/\b(?:a definir|sem endereco|incompleto|nao informado|sem numero|s\s*\/\s*n)\b/.test(plain))return null;
 return "https://www.google.com/maps/dir/?api=1&destination="+encodeURIComponent(address);
}
export function agendaWhatsAppUrl(phone:unknown){
 try{return "https://wa.me/"+normalizeWhatsAppPhone(String(phone??""));}catch{return null;}
}
export function agendaFieldUrl(id:string){return "/mobile?os="+encodeURIComponent(id);}
export function authorizedAgendaFieldOrder<T extends {id:string}>(search:string,orders:T[],canEdit:boolean){
 const id=new URLSearchParams(search).get("os");
 return canEdit&&id&&id.length<=128&&orders.some(order=>order.id===id)?id:null;
}
