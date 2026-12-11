import {createHmac,timingSafeEqual} from "node:crypto";
export function verifyIntegration(raw:string,timestamp:string,signature:string,secret:string,now=Date.now()){
 if(secret.length<32||!/^\d{10}$/.test(timestamp)||Math.abs(now-Number(timestamp)*1000)>300000||!/^sha256=[a-f0-9]{64}$/.test(signature))return false;
 const expected=createHmac("sha256",secret).update(timestamp+"."+raw).digest();
 return timingSafeEqual(expected,Buffer.from(signature.slice(7),"hex"));
}
export function parseIntegration(raw:string){
 const x:unknown=JSON.parse(raw);
 if(!x||typeof x!=="object"||Array.isArray(x))throw Error("Evento inválido.");
 const v=x as Record<string,unknown>;
 if(Object.keys(v).some(k=>!["id","status","category"].includes(k)))throw Error("Campos não permitidos.");
 // Identificadores e classificações técnicas: não enviar mensagens, telefones ou dados pessoais.
 const field=(value:unknown,max:number)=>{if(typeof value!=="string"||value.length>max||!value.trim()||!/^[\p{L}\p{N} _.:/-]+$/u.test(value))throw Error("Campo inválido.");return value.trim();};
 return {id:field(v.id,120),status:field(v.status,80),category:field(v.category,80)};
}
