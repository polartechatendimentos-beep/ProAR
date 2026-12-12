export type ProspectContact={
 website:string;email:string;phone:string;source:string;review:"pendente"|"revisado"|"nao_contatar";notes:string;
};
export const emptyProspectContact:ProspectContact={website:"",email:"",phone:"",source:"",review:"pendente",notes:""};
export function businessWebsite(value:unknown):string{
 if(typeof value!=="string"||value.length>300)return "";
 try{const url=new URL(value.trim());if(!["https:","http:"].includes(url.protocol)||url.username||url.password||!url.hostname.includes("."))return "";return url.href.length<=300?url.href:"";}catch{return "";}
}
export function parseProspectContact(value:unknown):ProspectContact{
 if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Ficha comercial inválida.");
 const x=value as Record<string,unknown>;
 if(Object.keys(x).some(k=>!["website","email","phone","source","review","notes"].includes(k)))throw Error("Campo de contato não permitido.");
 function field(k:string,max:number){const v=x[k];if(typeof v!=="string"||v.length>max)throw Error("Confira os campos de contato.");return v.trim();}
 const rawWebsite=field("website",300),website=businessWebsite(rawWebsite),email=field("email",160).toLowerCase(),rawPhone=field("phone",40),source=field("source",300),notes=field("notes",500);
 if(rawWebsite&&!website)throw Error("Informe um site HTTP ou HTTPS válido.");
 if(email&&!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email))throw Error("E-mail institucional inválido.");
 if(rawPhone&&!/^[+\d ()-]+$/.test(rawPhone))throw Error("Telefone comercial inválido.");
 let phone=rawPhone.replace(/\D/g,"");
 if(/^\d{10,11}$/.test(phone))phone="55"+phone;
 if(phone&&!/^55[1-9]\d{9,10}$/.test(phone))throw Error("Informe um telefone comercial brasileiro com DDD.");
 const review=x.review;
 if(review!=="pendente"&&review!=="revisado"&&review!=="nao_contatar")throw Error("Situação de revisão inválida.");
 if((website||email||phone||review!=="pendente")&&!source)throw Error("Registre a origem dos dados ou da decisão.");
 if(review==="revisado"&&!website&&!email&&!phone)throw Error("Informe um canal comercial antes de marcar como revisado.");
 return {website,email,phone,source,review,notes};
}
export function contactReadiness(contact?:ProspectContact){
 if(contact?.review==="nao_contatar")return "Não contatar";
 if(!contact||contact.review!=="revisado")return "Revisão pendente";
 return "Dados revisados · envio não autorizado";
}
