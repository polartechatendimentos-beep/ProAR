export const profileTones=["direto","acolhedor","formal"] as const;
export const profileDepartments=["Geral","Técnico","Financeiro","Comercial","PMOC"] as const;
export type ChatCompanyProfile={
  tone:typeof profileTones[number];
  serviceArea:string;
  catalog:string[];
  departments:(typeof profileDepartments[number])[];
};

export function validateChatCompanyProfile(value:unknown):ChatCompanyProfile|undefined{
  if(value===undefined)return undefined;
  if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("Perfil de atendimento inválido.");
  const p=value as Record<string,unknown>;
  if(!profileTones.some(tone=>tone===p.tone))throw new Error("Escolha um tom de voz válido.");
  if(typeof p.serviceArea!=="string"||p.serviceArea.trim().length>350||/[\u0000-\u001f\u007f]/.test(p.serviceArea.trim()))throw new Error("Informe a área atendida em uma linha, com até 350 caracteres.");
  if(!Array.isArray(p.catalog)||p.catalog.length>20||p.catalog.some(row=>typeof row!=="string"||!row.trim()||row.trim().length>90||/[\u0000-\u001f\u007f]/.test(row.trim())))throw new Error("Cadastre até 20 serviços, com até 90 caracteres por nome.");
  if(!Array.isArray(p.departments)||p.departments.length>profileDepartments.length||p.departments.some(row=>!profileDepartments.some(sector=>sector===row)))throw new Error("Selecione setores de atendimento válidos.");
  const catalog=[...new Map(p.catalog.map((row:string)=>[row.trim().normalize("NFC").toLocaleLowerCase("pt-BR"),row.trim()])).values()];
  return {tone:p.tone as ChatCompanyProfile["tone"],serviceArea:p.serviceArea.trim(),catalog,departments:profileDepartments.filter(sector=>sector==="Geral"||(p.departments as unknown[]).includes(sector))};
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
export function companyProfileFaq(profile:ChatCompanyProfile|undefined,text:string){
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
  return null;
}
