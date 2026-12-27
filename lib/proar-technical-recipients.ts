export type TechnicalRecipient={name:string;phone:string};
function normalizedPhone(input:unknown){
 if(typeof input!=="string"||!/^[+\d() .-]{10,25}$/.test(input))throw Error("Informe WhatsApp brasileiro com DDD.");
 const digits=input.replace(/\D/g,""),number=digits.length===10||digits.length===11?"55"+digits:digits;
 if(!/^55[1-9]\d\d{8,9}$/.test(number))throw Error("Informe WhatsApp brasileiro com DDD.");
 return number;
}
/** Contacts are tenant configuration, not a shared global phonebook. */
export function validateTechnicalRecipients(input:unknown):TechnicalRecipient[]{
 if(input===undefined)return [];
 if(!Array.isArray(input)||input.length>8)throw Error("Cadastre até oito responsáveis técnicos.");
 const rows=input.map(raw=>{
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Responsável técnico inválido.");
  const name=typeof raw.name==="string"?raw.name.trim().replace(/\s+/g," "):"";
  if(name.length<2||name.length>60||/[\u0000-\u001f\u007f]/.test(name)||/[<>]/.test(name))throw Error("Informe o nome do responsável técnico.");
  return {name,phone:normalizedPhone(raw.phone)};
 });
 if(new Set(rows.map(r=>r.phone)).size!==rows.length||new Set(rows.map(r=>r.name.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase())).size!==rows.length)throw Error("Há responsáveis ou números duplicados.");
 return rows;
}
/** An internal, generic alert without customer name, phone, address, report or
 * credentials. The operator reviews and sends it from their own WhatsApp. */
export function technicalAlertDraft(settings:{companyId:string;profile?:{technicalRecipients?:TechnicalRecipient[]}}|undefined,companyId:string,phone:string,sourceAccount?:string,customerPhone?:string){
 if(!settings||settings.companyId!==companyId||!sourceAccount||!/^55\d{10,11}$/.test(sourceAccount)||!customerPhone||!/^55\d{10,11}$/.test(customerPhone))return null;
 let rows:TechnicalRecipient[];try{rows=validateTechnicalRecipients(settings.profile?.technicalRecipients);}catch{return null;}
 const recipient=rows.find(r=>r.phone===phone);
 if(!recipient||phone===sourceAccount||phone===customerPhone)return null;
 const message="Olá, "+recipient.name+"! Há um atendimento técnico aguardando avaliação na Central do ProAR. Acesse o sistema com seu usuário para conferir o resumo e dar continuidade. Aviso interno • ProAR IA.";
 return {recipient,message,url:"https://wa.me/"+recipient.phone+"?text="+encodeURIComponent(message)};
}
