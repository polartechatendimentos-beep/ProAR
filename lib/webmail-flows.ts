export const mailFlowCatalog = [
  { id:"financeiro", name:"Financeiro", team:"Financeiro", human:true, words:"boleto, nota fiscal, pagamento, cobrança, segunda via, comprovante", text:"" },
  { id:"licitacao", name:"Licitações e contratos", team:"Licitações", human:true, words:"licitação, edital, pregão, empenho, contrato, ordem de compra", text:"" },
  { id:"orcamento", name:"Orçamento", team:"Comercial", human:false, words:"orçamento, cotação, preço, orçamento de instalação, quanto custa",
    text:"Olá! Para prepararmos o orçamento, qual serviço você precisa e em qual cidade será o atendimento?\n\nAtendimento {{empresa_nome}}" },
  { id:"agenda", name:"Agendamento", team:"Agenda", human:false, words:"agendar, agendamento, reagendar, remarcar, visita técnica",
    text:"Olá! Para a equipe consultar a agenda, pode confirmar o endereço do atendimento e o período de sua preferência?\n\nAtendimento {{empresa_nome}}" },
  { id:"tecnico", name:"Suporte técnico", team:"Técnico", human:false, words:"vazamento, pingando, não gela, código de erro, manutenção, higienização, não funciona",
    text:"Olá! Para entendermos o que está acontecendo, pode informar a marca e o modelo do aparelho e quando começou o problema? Uma foto da etiqueta também ajuda.\n\nAtendimento {{empresa_nome}}" },
] as const;

export type MailFlow = { id:typeof mailFlowCatalog[number]["id"]; enabled:boolean; words:string; text:string };
export type MailFlowsConfig = { revision:number; rules:MailFlow[] };
export const defaultMailFlows = ():MailFlow[] => mailFlowCatalog.map(({id,words,text})=>({id,words,text,enabled:true}));
export const flowWordsMax=280;
export const flowTextMax=2400;
const normalize=(value:string)=>value.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const terms=(words:string)=>Array.from(new Set(words.split(/[,\n]+/).map(normalize).filter(Boolean)));
const hasAny=(content:string,words:string[])=>words.some(word=>content.includes(" "+word+" "));
export function validateMailFlows(value:unknown):MailFlow[] {
 if(!Array.isArray(value)||value.length!==mailFlowCatalog.length)throw new Error("Configure as cinco categorias antes de salvar.");
 return mailFlowCatalog.map(({id,human},index)=>{
  const rule=value[index] as Partial<MailFlow>|null;
  if(!rule||typeof rule!=="object"||Array.isArray(rule)||Object.keys(rule).some(key=>!["id","enabled","words","text"].includes(key))||
    rule.id!==id||typeof rule.enabled!=="boolean"||typeof rule.words!=="string"||typeof rule.text!=="string")throw new Error("Fluxo de e-mail inválido.");
  const words=rule.words.trim(),text=rule.text.trim(),tokens=terms(words);
  if(words.length>flowWordsMax||tokens.length>20||tokens.some(word=>word.length<2)||(!tokens.length&&rule.enabled))throw new Error("Informe de 1 a 20 palavras ou expressões por fluxo ativo.");
  if(text.length>flowTextMax||(human&&text)||(!human&&rule.enabled&&!text)||/\{\{(?!empresa_nome\}\})/.test(text))throw new Error("Revise o texto. A única variável disponível é {{empresa_nome}}.");
  return {id,enabled:rule.enabled,words,text};
 });
}

type Suggestion = { kind:"draft"; title:string; team:string; text:string } | { kind:"review"|"ignore"; title:string; team?:string; reason:string };
function currentBody(raw:string){
 return raw.slice(0,9000).split(/\r?\n/).filter(line=>!/^\s*>/.test(line))
 .join("\n").split(/^\s*(?:-{2,}\s*(?:mensagem original|forwarded message|original message)|Em .{3,140} escreveu:|On .{3,140} wrote:)\s*$/im,1)[0];
}
export function evaluateMailFlow(rules:MailFlow[], input:{subject:string; text:string; recipient?:string; automatic?:boolean}, companyName:string):Suggestion {
 const subject=" "+normalize(input.subject.slice(0,300))+" ";
 const body=" "+normalize(currentBody(input.text))+" ";
 if(input.automatic||/^(?:no[._-]?reply|do[._-]?not[._-]?reply|nao[._-]?responda|mailer-daemon|postmaster)@/i.test(input.recipient||"")||
    hasAny(subject,["resposta automatica","automatic reply","out of office","delivery status notification","falha na entrega"]))
  return {kind:"ignore",title:"Mensagem automática",reason:"Sem sugestão de resposta para avisos automáticos e devoluções."};
 if(hasAny(subject+body,["cheiro de queimado","fumaca","faisca","choque eletrico","agua perto da tomada","disjuntor desarmando"]))
  return {kind:"review",title:"Revisão prioritária",team:"Técnico",reason:"Há sinal de risco. A equipe deve avaliar antes de responder."};
 const matches=(words:string[])=>hasAny(subject,words)||hasAny(body,words);
 for(const item of mailFlowCatalog){
  if(!item.human)continue;
  const config=rules.find(rule=>rule.id===item.id);
  if(matches(terms(item.words))||(config?.enabled&&matches(terms(config.words))))
   return {kind:"review",title:item.name,team:item.team,reason:"Confirme os dados com a equipe antes de responder. Nada foi encaminhado."};
 }
 const matched=mailFlowCatalog.flatMap(item=>{
  const rule=rules.find(r=>r.id===item.id);
  return !item.human&&rule?.enabled&&matches(terms(rule.words))?[{item,rule}]:[];
 });
 if(matched.length===1){
  const {item,rule}=matched[0];
  const label=companyName.trim().slice(0,120)||"da empresa";
  return {kind:"draft",title:item.name,team:item.team,text:rule.text.replaceAll("{{empresa_nome}}",()=>label)};
 }
 return {kind:"review",title:"Revisão da equipe",reason:matched.length?"O e-mail combina assuntos de mais de um fluxo. Confira o contexto antes de responder.":"Nenhum fluxo correspondeu ao e-mail. A equipe pode responder pelo editor."};
}
