export type OrderCreateField = "customer" | "contact" | "date" | "time" | "technician" | "service";
export type OrderCreateProblem = { field: OrderCreateField; message: string };
type CreationInput = {client:string;date:string;financialStatus?:string;draft:boolean};

export function orderCreationProblem(input:CreationInput):OrderCreateProblem|null{
 if(!input.client.trim())return {field:"customer",message:"Selecione o cliente na aba Geral e Agendamento."};
 if(input.financialStatus==="Bloqueado")return {field:"customer",message:"O cliente está bloqueado financeiramente. Solicite a liberação antes de criar a OS."};
 if(!input.draft&&!/^\d{4}-\d{2}-\d{2}$/.test(input.date))return {field:"date",message:"Informe a data do atendimento no topo da janela, ou use Salvar como rascunho."};
 return null;
}

export function orderCreationIssue(input:CreationInput):string|null{
 return orderCreationProblem(input)?.message ?? null;
}

/** Telefone com DDD (10 ou 11 dígitos, aceitando o prefixo 55). */
export function hasReachablePhone(...values:Array<string|undefined|null>){
 return values.some(value=>{const digits=String(value||"").replace(/\D/g,"").replace(/^55(?=\d{10,11}$)/,"");return digits.length===10||digits.length===11;});
}

/** Validação para fluxos que exigem contato antes de agendar (por exemplo, atendimento automático). */
export function orderContactProblem(input:{phone?:string|null;whatsapp?:string|null;draft:boolean}):OrderCreateProblem|null{
 if(input.draft||hasReachablePhone(input.phone,input.whatsapp))return null;
 return {field:"contact",message:"Cadastre o telefone ou WhatsApp com DDD do cliente para agendar. Sem ele não há confirmação de visita, cobrança nem lembrete. Ou salve como rascunho."};
}

export function orderScheduleProblem(input:{time:string;tech:string;description:string;catalogCount:number}):OrderCreateProblem|null{
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time))return {field:"time",message:"Informe o horário de início para agendar, ou salve como rascunho."};
 if(!input.tech.trim()||/^(não definido|a definir)$/i.test(input.tech))return {field:"technician",message:"Selecione o técnico responsável para agendar, ou salve como rascunho."};
 if(!input.description.trim()&&!input.catalogCount)return {field:"service",message:"Descreva o serviço solicitado ou selecione um serviço do catálogo."};
 return null;
}

export function shortOrderSchedule(date:string,time:string){
 const match=/^\d{4}-(\d{2})-(\d{2})$/.exec(date);
 return match&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time)?`${match[2]}/${match[1]} às ${time}`:"";
}

/** Manual scheduling remains independent from outbound customer communication. */
export function orderContactPlan(input:{phone?:string|null;whatsapp?:string|null;updates:boolean;reminder:boolean;statusUpdates:boolean;nps:boolean}){
 const phone=[input.whatsapp,input.phone].find(value=>hasReachablePhone(value))?.trim()||"";
 const available=Boolean(phone);
 return {phone,available,whatsappUpdatesEnabled:available&&input.updates,whatsappAppointmentReminderEnabled:available&&input.updates&&input.reminder,whatsappStatusUpdatesEnabled:available&&input.updates&&input.statusUpdates,npsEnabled:available&&input.nps};
}
