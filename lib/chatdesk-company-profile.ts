import {isGreetingOnly} from "./chatdesk-conversation-quality.ts";
import {validateCommercialPaymentPolicies,type CommercialPaymentPolicy} from "./proar-commercial-payment-policy.ts";
import {safeGoogleReviewUrl} from "./service-order-nps.ts";
import {readKnowledgeEvents,type KnowledgeEvent} from "./proar-knowledge-governance.ts";
import {validateLearnedFaqs,learnedFaqReply,type LearnedFaq} from "./proar-attendance-learning.ts";
import {validateTechnicalRecipients,type TechnicalRecipient} from "./proar-technical-recipients.ts";

export const profileTones=["direto","acolhedor","formal"] as const;
export const profileDepartments=["Geral","Técnico","Financeiro","Comercial","PMOC"] as const;
export type ChatCompanyProfile={
  tone:typeof profileTones[number];
  welcomeMenu?:boolean;
  learnedFaqs?:LearnedFaq[];
  knowledgeGovernance?:boolean;
  knowledgeHistory?:KnowledgeEvent[];
  technicalRecipients?:TechnicalRecipient[];
  technicalHandoffAlerts?:boolean;
  commercialPaymentPolicies?:CommercialPaymentPolicy[];
  audioTranscriptionEnabled?:boolean;
  photoLabelEnabled?:boolean;
  serviceArea:string;
  catalog:string[];
  departments:(typeof profileDepartments[number])[];
  /** Endereço https do Google para o convite opcional de avaliação pública, mostrado após a pesquisa da OS. */
  googleReviewUrl?:string;
};

export function validateChatCompanyProfile(value:unknown):ChatCompanyProfile|undefined{
  if(value===undefined)return undefined;
  if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("Perfil de atendimento inválido.");
  const p=value as Record<string,unknown>;
  if(!profileTones.some(tone=>tone===p.tone))throw new Error("Escolha um tom de voz válido.");
  if(typeof p.serviceArea!=="string"||p.serviceArea.trim().length>350||/[\u0000-\u001f\u007f]/.test(p.serviceArea.trim()))throw new Error("Informe a área atendida em uma linha, com até 350 caracteres.");
  if(!Array.isArray(p.catalog)||p.catalog.length>20||p.catalog.some(row=>typeof row!=="string"||!row.trim()||row.trim().length>90||/[\u0000-\u001f\u007f]/.test(row.trim())))throw new Error("Cadastre até 20 serviços, com até 90 caracteres por nome.");
  if(!Array.isArray(p.departments)||p.departments.length>profileDepartments.length||p.departments.some(row=>!profileDepartments.some(sector=>sector===row)))throw new Error("Selecione setores de atendimento válidos.");
  if(p.welcomeMenu!==undefined&&typeof p.welcomeMenu!=="boolean")throw new Error("Configuração do menu inválida.");
  const reviewText=typeof p.googleReviewUrl==="string"?p.googleReviewUrl.trim():"";
  if(p.googleReviewUrl!==undefined&&typeof p.googleReviewUrl!=="string")throw new Error("Link de avaliação inválido.");
  const googleReviewUrl=safeGoogleReviewUrl(reviewText);
  if(reviewText&&!googleReviewUrl)throw new Error("Informe o link de avaliação do Google começando com https:// (ex.: https://g.page/r/...).");
  const catalog=[...new Map(p.catalog.map((row:string)=>[row.trim().normalize("NFC").toLocaleLowerCase("pt-BR"),row.trim()])).values()];
  const learnedFaqs=validateLearnedFaqs(p.learnedFaqs),technicalRecipients=validateTechnicalRecipients(p.technicalRecipients);
  if(p.photoLabelEnabled!==undefined&&typeof p.photoLabelEnabled!=="boolean")throw Error("Configuração de leitura fotográfica inválida.");
  if(p.audioTranscriptionEnabled!==undefined&&typeof p.audioTranscriptionEnabled!=="boolean")throw Error("Configuração de transcrição inválida.");
  if(p.technicalHandoffAlerts!==undefined&&typeof p.technicalHandoffAlerts!=="boolean")throw Error("Configuração de avisos técnicos inválida.");
  if(p.technicalHandoffAlerts===true&&!technicalRecipients.length)throw Error("Cadastre os responsáveis antes de ativar os avisos.");
  const commercialPaymentPolicies=validateCommercialPaymentPolicies(p.commercialPaymentPolicies);
  return {...(p.knowledgeGovernance===true?{knowledgeGovernance:true}:{}),...(p.knowledgeHistory!==undefined?{knowledgeHistory:readKnowledgeEvents(p.knowledgeHistory)}:{}),...(p.commercialPaymentPolicies!==undefined?{commercialPaymentPolicies}:{}),...(p.photoLabelEnabled===true?{photoLabelEnabled:true}:{}),...(p.audioTranscriptionEnabled===true?{audioTranscriptionEnabled:true}:{}),...(p.learnedFaqs!==undefined?{learnedFaqs}:{}),...(p.technicalRecipients!==undefined?{technicalRecipients}:{}),...(p.technicalHandoffAlerts===true?{technicalHandoffAlerts:true}:{}),tone:p.tone as ChatCompanyProfile["tone"],serviceArea:p.serviceArea.trim(),catalog,...(p.welcomeMenu===true?{welcomeMenu:true}:{}),...(googleReviewUrl?{googleReviewUrl}:{}),departments:profileDepartments.filter(sector=>sector==="Geral"||(p.departments as unknown[]).includes(sector))};
}

export function defaultChatCompanyProfile():ChatCompanyProfile{
  return {tone:"direto",serviceArea:"",catalog:[],departments:[...profileDepartments]};
}

export function configuredChatDepartment(profile:ChatCompanyProfile|undefined,sector:ChatCompanyProfile["departments"][number]){
  return !profile||profile.departments.includes(sector)?sector:"Geral";
}

export function configuredChatGreeting(profile:ChatCompanyProfile|undefined,companyName:string){
  const company=companyName ? " da "+companyName : "";
  if(profile?.tone==="formal")return "Olá. Sou o assistente virtual"+company+".";
  if(profile?.tone==="acolhedor")return "Oi! Sou o assistente virtual"+company+". Estou aqui para ajudar.";
  return "Assistente virtual"+company+".";
}

/** Only known, tenant-approved facts for two explicit FAQ intents. This cannot start an ERP action. */
export function companyProfileFaq(profile:ChatCompanyProfile|undefined,text:string,hours?:readonly {day:number;opens:string;closes:string}[]){
  const question=text.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().trim().replace(/[?!.,]+$/,"");
  if(hours?.length&&/^(?:(?:bom dia|boa tarde|boa noite|oi|ola)[, ]+)?(?:que horas (?:abre[m]?|fecha[m]?)|qual (?:e )?o horario (?:de funcionamento|de atendimento)|horario de funcionamento)$/.test(question)){
    const names=["Domingo","Segunda","Terça","Quarta","Quinta","Sexta","Sábado"];
    const time=/^([01]\d|2[0-3]):[0-5]\d$/;
    if(hours.every(h=>Number.isInteger(h.day)&&h.day>=0&&h.day<=6&&time.test(h.opens)&&time.test(h.closes)&&h.opens<h.closes)&&new Set(hours.map(h=>h.day)).size===hours.length){
      return {key:"perfil:horarios",reply:"Nosso horário de atendimento cadastrado:\n"+[...hours].sort((a,b)=>(a.day+6)%7-(b.day+6)%7).map(h=>names[h.day]+": "+h.opens+" às "+h.closes).join("\n")+". Como posso te ajudar?"};
    }
  }
  if(!profile)return null;
  const value=text.trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").replace(/[?!.,]+$/,"").trim();
  const lead=profile.tone==="acolhedor"?"Claro! ":"";
  const next=profile.tone==="formal"?"Qual atendimento você deseja solicitar?":"Como posso te ajudar?";
  if(profile.catalog.length&&/^(?:quais (?:sao )?(?:os |seus )?servicos(?: (?:que )?voces (?:fazem|oferecem))?|que servicos voces (?:fazem|oferecem))$/.test(value)){
    return {key:"perfil:servicos",reply:lead+"Nossos serviços cadastrados incluem "+profile.catalog.join(", ")+". "+next};
  }
  if(profile.serviceArea&&/^(?:onde voces atendem|voces atendem onde|qual (?:e )?a area de atendimento|quais cidades voces atendem)$/.test(value)){
    return {key:"perfil:regiao",reply:lead+"Área de atendimento: "+profile.serviceArea+". Qual é a cidade do serviço?"};
  }
  return learnedFaqReply(profile.learnedFaqs,text,profile.knowledgeGovernance===true);
}

const welcomeChoices = [
  {label:"Insumos para instalação", sector:"Comercial", reply:"Quais materiais você precisa e em que quantidade?"},
  {label:"Venda de ar-condicionado", sector:"Comercial", reply:"Você procura só o aparelho ou quer incluir a instalação?"},
  {label:"Manutenção de ar-condicionado", sector:"Técnico", reply:"O que está acontecendo com o aparelho?"},
  {label:"Financeiro", sector:"Financeiro", reply:"Você precisa de segunda via, comprovante ou ajuda com outro assunto financeiro?"},
  {label:"Outros assuntos", sector:"Geral", reply:"Me conta em poucas palavras como posso ajudar."},
] as const;
type WelcomeMessage = {id:string;direction:string;actor?:string;assistantReplyKey?:string;status?:string;deliveryStatus?:string;at:string};
type WelcomePlan = {key:string;reply:string;first:false;handoff:false;sector?:ChatCompanyProfile["departments"][number]};
const normalizeMenuText=(value:string)=>value.trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").replace(/[.,!?]+$/,"").trim();

/** The number is only meaningful as a direct answer to a recent menu. */
export function welcomeMenuReply(companyName:string, messages:readonly WelcomeMessage[], event:{id:string;text:string}, now=Date.now()):WelcomePlan|null{
  const previous=messages.slice(0,messages.findIndex(item=>item.id===event.id&&item.direction==="in")).findLast(item=>item.direction==="in"||item.direction==="out");
  if(!messages.some(item=>item.id===event.id&&item.direction==="in"))return null;
  const value=normalizeMenuText(event.text);
  if(!previous&&isGreetingOnly(event.text)){
    const company=companyName.trim()||"nossa empresa";
    return {key:"menu:welcome",first:false,handoff:false,reply:[
      "Olá! Seja bem-vindo à "+company+". Sou o assistente virtual. Como posso ajudar?",
      ...welcomeChoices.map((option,index)=>String(index+1)+"️⃣ "+option.label),
      "Pode responder com o número ou escrever o que você precisa.",
    ].join("\n")};
  }
  const sentAt=Date.parse(previous?.at||"");
  if(previous?.direction!=="out"||previous.actor!=="local-assistant"||previous.assistantReplyKey!=="menu:welcome"
    ||previous.status!=="accepted"||previous.deliveryStatus==="failed"
    ||!Number.isFinite(sentAt)||now-sentAt>30*60_000||now<sentAt)return null;
  const numeric=value.match(/^(?:opcao\s+)?([1-5])(?:\ufe0f?\u20e3)?$/);
  const index=numeric ? Number(numeric[1])-1 : welcomeChoices.findIndex(option=>normalizeMenuText(option.label)===value);
  const selected=welcomeChoices[index];
  return selected?{key:"menu:option:"+String(index+1),reply:selected.reply,sector:selected.sector,first:false,handoff:false}:null;
}
