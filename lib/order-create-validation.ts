export type OrderCreateField = "customer" | "date" | "time" | "technician" | "service";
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
