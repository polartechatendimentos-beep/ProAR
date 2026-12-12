import type {ProspectLead} from "./chatdesk-prospect-plans.ts";
export const sdrSegments=["Clínicas odontológicas","Clínicas médicas","Hospitais","Drogarias","Supermercados","Academias","Restaurantes","Hotéis","Escolas","Concessionárias"] as const;
export const sdrServices=["PMOC e manutenção preventiva","Higienização de ar-condicionado","Venda e instalação","Manutenção corretiva","Contratos de manutenção","Soluções em climatização"] as const;
export type SdrChannel="email"|"whatsapp";
export type SdrTone="profissional"|"cordial"|"direto";
export type SdrInput={segment:string;service:string;channel:SdrChannel;tone:SdrTone};
export type SdrDraft={channel:SdrChannel;subject:string;message:string;source:"local"|"ia"|"editado"};
export const optOutText="Caso prefira não receber novas comunicações, basta nos informar.";
const benefits:Record<string,string>={"Clínicas odontológicas":"o conforto de pacientes e equipe e a conservação dos equipamentos","Clínicas médicas":"o conforto de pacientes e equipe e a continuidade da operação","Hospitais":"a organização da manutenção e a continuidade operacional","Drogarias":"o conforto do ambiente e a conservação dos equipamentos","Supermercados":"o conforto de clientes e equipe e a conservação dos equipamentos","Academias":"o conforto térmico durante as atividades","Restaurantes":"o conforto do ambiente de atendimento","Hotéis":"o conforto dos hóspedes e a conservação dos equipamentos","Escolas":"o conforto de alunos e equipe","Concessionárias":"o conforto do showroom e da equipe"};
export function parseSdrInput(value:unknown):SdrInput{
 if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Parâmetros inválidos.");
 const x=value as Record<string,unknown>;
 if(Object.keys(x).some(k=>!["segment","service","channel","tone"].includes(k)))throw Error("Campo não permitido.");
 if(typeof x.segment!=="string"||!sdrSegments.some(s=>s===x.segment)||typeof x.service!=="string"||!sdrServices.some(s=>s===x.service))throw Error("Selecione um segmento e serviço da lista.");
 if(x.channel!=="email"&&x.channel!=="whatsapp")throw Error("Canal inválido.");
 if(x.tone!=="profissional"&&x.tone!=="cordial"&&x.tone!=="direto")throw Error("Tom inválido.");
 return {segment:x.segment,service:x.service,channel:x.channel,tone:x.tone};
}
export function localSdrBody(input:SdrInput){
 const benefit=benefits[input.segment]||"o conforto e a conservação dos equipamentos";
 const offer=input.service.toLocaleLowerCase("pt-BR");
 if(input.tone==="direto")return "Oferecemos "+offer+". Podemos conversar sobre uma avaliação das necessidades de climatização do estabelecimento?";
 if(input.tone==="cordial")return "Gostaríamos de apresentar nossas soluções de "+offer+", com atenção a "+benefit+". Podemos encaminhar mais informações sobre nossos serviços?";
 return "Oferecemos "+offer+", com foco em "+benefit+". Gostaríamos de apresentar nossas soluções e avaliar uma possível parceria comercial. Podemos encaminhar uma apresentação?";
}
export function canPrepareSdr(lead:ProspectLead,channel:SdrChannel){
 return lead.status==="qualificado"&&lead.contact?.review==="revisado"&&Boolean(channel==="email"?lead.contact.email:lead.contact.phone);
}
export function composeSdrDraft(input:SdrInput,body:string,company:string,recipient:string,source:"local"|"ia"):SdrDraft{
 const clean=(v:string)=>v.replace(/[\r\n\t]+/g," ").trim();
 const signature=clean(company)||"nossa empresa";
 const name=clean(recipient);
 const greeting=input.channel==="email"?"Prezada equipe"+(name?" de "+name:"")+",":"Olá"+(name?", equipe de "+name:"") +"! Tudo bem?";
 return {channel:input.channel,subject:input.channel==="email"?"Apresentação de serviços de climatização":"",message:greeting+"\n\nSomos da "+signature+". "+body.trim()+"\n\n"+optOutText+"\n\n"+signature,source};
}
export function parseSdrDraft(value:unknown):SdrDraft{
 if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Rascunho comercial inválido.");
 const x=value as Record<string,unknown>;
 if(Object.keys(x).some(k=>!["channel","subject","message","source"].includes(k)))throw Error("Campo de rascunho não permitido.");
 if(x.channel!=="email"&&x.channel!=="whatsapp")throw Error("Canal inválido.");
 if(x.source!=="local"&&x.source!=="ia"&&x.source!=="editado")throw Error("Origem inválida.");
 if(typeof x.subject!=="string"||x.subject.length>150||/[\r\n]/.test(x.subject)||(x.channel==="email"?!x.subject.trim():Boolean(x.subject)))throw Error("Assunto inválido.");
 if(typeof x.message!=="string"||x.message.length>2000||!x.message.trim())throw Error("Mensagem inválida.");
 if(!x.message.includes(optOutText))throw Error("Mantenha a instrução de recusa: "+optOutText);
 return {channel:x.channel,subject:x.subject.trim(),message:x.message.trim(),source:x.source};
}
