import {validateCpf,validateCnpj,normalizeCustomerDocument} from "./customer-validation.ts";
import type {CustomerAddress} from "./customer-address";
export type InlineOrderCustomerDraft=CustomerAddress&{name:string;legalName:string;tradeName:string;doc:string;phone:string;email:string;city:string;state:string;address:string;organizationType?:"Empresa"|"Pessoa Física"|"Prefeitura"|"Órgão Público"|"Autarquia"|"Fundação"|"Entidade Pública"|"Outro"};
type Existing={id:string;name:string;doc?:string;phone?:string;whatsapp?:string;email?:string;status?:string};
const digits=(v?:string)=>String(v||"").replace(/\D/g,"");
const normalizePhone=(v?:string)=>digits(v).replace(/^55(?=\d{10,11}$)/,"");
const normalized=(v:string)=>v.normalize("NFD").replace(/\p{Diacritic}/gu,"").trim().toLowerCase().replace(/\s+/g," ");
export function inlineOrderCustomerMatches(draft:InlineOrderCustomerDraft,customers:readonly Existing[]){
 const doc=normalizeCustomerDocument(draft.doc),phone=normalizePhone(draft.phone),name=normalized(draft.name||""),email=draft.email.trim().toLowerCase();
 return customers.filter(c=>(doc&&normalizeCustomerDocument(c.doc)===doc)||(phone&&[c.phone,c.whatsapp].some(v=>normalizePhone(v)===phone))||(name&&normalized(c.name)===name)||(email&&email===(c.email||"").trim().toLowerCase()));
}
export function inlineCustomerProblem(draft:InlineOrderCustomerDraft,customers:readonly Existing[]){
 const name=draft.name.trim(),doc=normalizeCustomerDocument(draft.doc),phone=normalizePhone(draft.phone);
 if(!name||name.length>180)return "Informe o nome do cliente.";
 if(draft.doc.trim()&&!(doc.length===11?validateCpf(doc):doc.length===14&&validateCnpj(doc)))return "Confira o CPF/CNPJ ou deixe em branco.";
 if(draft.phone.trim()&&!/^[1-9]\d{9,10}$/.test(phone))return "Confira o telefone com DDD ou deixe em branco.";
 if(draft.email.trim()&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim()))return "Confira o e-mail ou deixe em branco.";
 if(draft.state.trim()&&!/^[A-Z]{2}$/.test(draft.state.trim().toUpperCase()))return "Confira a UF ou deixe em branco.";
 if(inlineOrderCustomerMatches(draft,customers).length)return "Já existe um cadastro com nome, telefone, e-mail ou documento correspondente. Selecione o cadastro ou corrija os dados.";
 return null;
}
export function inlineOrderCustomerAddress(draft:InlineOrderCustomerDraft){
 return draft.address.trim()||[draft.street,draft.addressNumber,draft.complement,draft.neighborhood,[draft.city,draft.state].filter(Boolean).join(" - "),draft.zipCode].map(v=>v?.trim()).filter(Boolean).join(", ");
}
/** Both records are submitted in the same state revision. The token remains stable on retry. */
export function prepareInlineOrderCustomer(draft:InlineOrderCustomerDraft,customers:readonly Existing[],requestId:string){
 if(!/^[a-zA-Z0-9-]{12,100}$/.test(requestId))throw Error("Identificação do agendamento não confirmada.");
 const issue=inlineCustomerProblem(draft,customers);if(issue)throw Error(issue);
 const id="CLI-OS-"+requestId;if(customers.some(c=>c.id===id))throw Error("Cadastro já registrado; confira a lista antes de repetir.");
 const name=draft.name.trim(),doc=normalizeCustomerDocument(draft.doc),organizationType=draft.organizationType||"Pessoa Física";
 return {id,name,legalName:draft.legalName.trim()||name,tradeName:draft.tradeName.trim()||name,doc,contact:"",phone:draft.phone.trim(),email:draft.email.trim(),address:inlineOrderCustomerAddress(draft),city:draft.city.trim(),state:draft.state.trim().toUpperCase(),street:draft.street?.trim(),addressNumber:draft.addressNumber?.trim(),zipCode:draft.zipCode?.trim(),neighborhood:draft.neighborhood?.trim(),complement:draft.complement?.trim(),units:0,status:"Ativo",organizationType,personType:doc.length===11||(!doc&&organizationType==="Pessoa Física")?"PF" as const:"PJ" as const,financialStatus:"Liberado" as const};
}
