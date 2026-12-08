export const webmailResponseTemplates = [
 {id:"orcamento",label:"Pedido de orçamento", text:"Olá! Obrigado pelo contato. Para prepararmos o orçamento, pode me informar qual é o serviço e em qual cidade será o atendimento?"},
 {id:"retorno",label:"Acompanhar orçamento",text:"Olá! Você conseguiu conferir o orçamento? Se tiver alguma dúvida sobre o serviço ou as condições, posso ajudar por aqui."},
 {id:"agendamento",label:"Combinar visita",text:"Olá! Para verificar a disponibilidade da equipe, pode me confirmar o local do atendimento e o melhor período para a visita?"},
 {id:"licitacao",label:"Documentos e licitação",text:"Olá! Obrigado pelo contato. Pode me informar o número do processo ou da ordem de compra? Assim a equipe consegue conferir a documentação correta."},
] as const;

type Row=Record<string,unknown>;
type Context={kind:"none"|"ambiguous"}|{kind:"matched";customer:{id:string;name:string};orders:{id:string;status:string}[]};
const email = (value:unknown) => typeof value==="string"?value.trim().toLowerCase():"";
const text = (value:unknown,max:number) => typeof value==="string"?value.slice(0,max):"";
export function webmailSalesContext(sender:unknown,customers:Row[],orders:Row[]):Context{
 const addr=email(sender);
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(addr))return {kind:"none"};
 const matches=customers.filter(row=>email(row.email)===addr);
 if(matches.length!==1)return {kind:matches.length?"ambiguous":"none"};
 const row=matches[0];
 const id=text(row.id,100),name=text(row.name,160);
 if(!id||!name)return {kind:"none"};
 return {kind:"matched",customer:{id,name},orders:orders.filter(order=>order.customerId===row.id)
  .sort((a,b)=>text(b.date,15).localeCompare(text(a.date,15))).slice(0,5)
  .map(order=>({id:text(order.id,100),status:text(order.status,70)})).filter(order=>Boolean(order.id))};
}
export type WebmailContext=ReturnType<typeof webmailSalesContext>;
