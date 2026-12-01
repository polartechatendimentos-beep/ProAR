// Editorial drafts only. This module does not register triggers or deliver messages.
export const messageFlowGroups = [
  {id:"triagem", title:"Boas-vindas e triagem 24/7", trigger:"Primeiro contato ou retorno sem atendimento aberto. Preserve o contexto quando a conversa estiver em andamento.", steps:[
    {id:"novo", title:"Novo contato", text:"Olá! Sou o assistente virtual da {{empresa_nome}}. Como posso ajudar? Pode escrever com suas palavras:\n1️⃣ Orçamento ou instalação\n2️⃣ Higienização ou manutenção preventiva\n3️⃣ Conserto\n4️⃣ Acompanhar OS ou falar com o financeiro\n5️⃣ Falar com um atendente"},
    {id:"cliente", title:"Cliente reconhecido", text:"Olá, {{primeiro_nome}}! Aqui é o assistente virtual da {{empresa_nome}}. Você quer acompanhar um serviço, pedir um novo atendimento ou falar com o financeiro?"},
  ]},
  {id:"comercial", title:"Qualificação, orçamento e pré-OS", trigger:"Colete somente o próximo dado faltante. Consulte a tabela e a agenda antes das ofertas. Confirme os dados com o cliente e confirme a OS só após a gravação.", steps:[
    {id:"coleta", title:"Pergunta de qualificação", text:"Para eu entender o serviço, você sabe o tipo e a capacidade do aparelho? Se não souber, pode mandar uma foto da etiqueta."},
    {id:"tabela", title:"Preço vigente e horários consultados", text:"Para {{servico_nome}}, o valor de referência é a partir de {{valor_base}}. A agenda mostra {{proximo_horario_1}} ou {{proximo_horario_2}}. Qual prefere? Ainda não reservei nenhum horário."},
    {id:"revisao", title:"Revisão antes da reserva", text:"Posso confirmar {{servico_nome}} em {{endereco_atendimento}}, no dia {{data_agendamento}}, às {{hora_agendamento}}?"},
    {id:"agendada", title:"OS gravada e agendada", text:"Confirmado, {{primeiro_nome}}! A OS #{{os_numero}} para {{servico_nome}} ficou agendada em {{endereco_atendimento}} no dia {{data_agendamento}}, às {{hora_agendamento}}."},
    {id:"complexo", title:"Orçamento técnico encaminhado", text:"Esse serviço precisa de um orçamento técnico. Registrei os detalhes e deixei seu pedido com a equipe comercial da {{empresa_nome}}."},
  ]},
  {id:"consultas", title:"Consulta de OS e financeiro", trigger:"Valide a identidade e o vínculo com o registro da empresa antes de revelar dados. Identificação por telefone sozinha não libera cobrança ou anexos.", steps:[
    {id:"os", title:"Situação da OS identificada", text:"Sua OS #{{os_numero}} para {{servico_nome}} está com a situação: {{os_status}}. Você precisa ajustar algo ou quer falar com a equipe?"},
    {id:"cobranca", title:"Segunda via no canal seguro", text:"A segunda via está disponível no canal seguro da {{empresa_nome}}: {{link_cobranca}}. Você poderá consultar os dados lá depois da validação."},
  ]},
  {id:"followup", title:"Acompanhamento de orçamentos", trigger:"Prévia de +2 h, +24 h e +72 h. Cancele a fila se houver resposta, recusa, mudança do orçamento ou transferência humana. Fora da janela, só use modelo aprovado e elegível.", steps:[
    {id:"2h", title:"Após 2 horas", text:"Oi, {{primeiro_nome}}! Ficou alguma dúvida sobre o orçamento #{{orcamento_numero}} da {{empresa_nome}}? Posso ajudar por aqui."},
    {id:"24h", title:"Após 24 horas", text:"Olá, {{primeiro_nome}}! Se ainda quiser seguir com o orçamento #{{orcamento_numero}}, posso pedir à equipe que confira os horários disponíveis."},
    {id:"72h", title:"Após 72 horas", text:"Oi, {{primeiro_nome}}! Vou parar os lembretes sobre o orçamento #{{orcamento_numero}} por aqui. Se quiser retomar, é só responder."},
  ]},
  {id:"ciclo", title:"Notificações de OS, pós-venda e reativação", trigger:"Use eventos reais da OS e não repita notificações. A reativação exige autorização específica de marketing. Ofereça avaliação pública independentemente da nota privada.", steps:[
    {id:"lembrete", title:"Lembrete de atendimento", text:"Olá, {{primeiro_nome}}! Seu atendimento com a {{empresa_nome}} está previsto para {{data_agendamento}}, às {{hora_agendamento}} (OS #{{os_numero}}). Pode confirmar ou avisar se precisar reagendar?"},
    {id:"caminho", title:"Técnico em deslocamento", text:"O técnico {{tecnico_nome}} já está a caminho para o serviço da OS #{{os_numero}}."},
    {id:"conclusao", title:"Conclusão e pesquisa de satisfação", text:"Concluímos o serviço da OS #{{os_numero}}. De 1 a 5, que nota você dá para o seu atendimento com a {{empresa_nome}}?"},
    {id:"google", title:"Convite neutro para avaliação", text:"Se quiser compartilhar sua experiência com a {{empresa_nome}}, você pode deixar uma avaliação no Google: {{link_google}}. A avaliação é opcional."},
    {id:"reativacao", title:"Reativação após 180 dias", text:"Oi, {{primeiro_nome}}! Já passaram cerca de seis meses desde a manutenção com a {{empresa_nome}}. Quer conversar sobre uma revisão preventiva? Se preferir não receber esses avisos, é só dizer “Parar”."},
  ]},
  {id:"suporte", title:"Atendimento humano, expediente e opt-out", trigger:"Só informe transferência ou recusa registradas após o sistema confirmar. Preserve a pausa quando a equipe assumir. Não prometa prazo de retorno.", steps:[
    {id:"humano", title:"Transferência registrada", text:"Deixei seu atendimento e o resumo da conversa com o setor {{setor_nome}} da {{empresa_nome}}. A equipe vai continuar por aqui."},
    {id:"expediente", title:"Fora do expediente", text:"Nossa equipe atende em {{horario_comercial}}. Seu pedido ficou registrado com o protocolo {{protocolo_ou_os}} para a equipe conferir."},
    {id:"optout", title:"Recusa registrada", text:"Tudo certo. Registrei que você não quer mais receber mensagens automáticas da {{empresa_nome}}. Você pode voltar a falar com a gente quando precisar."},
  ]},
] as const;

export const flowPreviewExamples: Readonly<Record<string,string>> = {
  empresa_nome:"Empresa de exemplo", primeiro_nome:"Marina", horario_comercial:"segunda a sexta, das 8h às 18h",
  servico_nome:"higienização", valor_base:"R$ 180,00", proximo_horario_1:"terça, às 10h", proximo_horario_2:"quinta, às 14h",
  data_agendamento:"15/12/2026", hora_agendamento:"10h", endereco_atendimento:"Rua Exemplo, 100", os_numero:"1024",
  os_status:"Agendada", tecnico_nome:"Equipe técnica", link_cobranca:"https://example.com/segunda-via",
  orcamento_numero:"305", link_google:"https://example.com/avaliacao", setor_nome:"Comercial", protocolo_ou_os:"AT-1024",
};
export const MESSAGE_FLOW_TEXT_MAX=1200;
export const messageFlowDefaultTexts:Readonly<Record<string,string>>=Object.fromEntries(
  messageFlowGroups.flatMap(group=>group.steps.map(step=>[group.id+"."+step.id,step.text])),
);
const placeholderPattern=/\{\{\s*([a-z_][a-z_0-9]*)\s*\}\}/gi;
export function validateMessageFlowTexts(raw:unknown):Record<string,string>{
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw new Error("Rascunho inválido.");
  const result:Record<string,string>={};
  for(const [key,value] of Object.entries(raw)){
    if(!Object.hasOwn(messageFlowDefaultTexts,key))throw new Error("Etapa desconhecida.");
    if(typeof value!=="string"||value.trim().length<2||value.length>MESSAGE_FLOW_TEXT_MAX)throw new Error("Cada mensagem deve ter entre 2 e 1.200 caracteres.");
    const remainder=value.replace(placeholderPattern,(_match,name:string)=>{
      if(!Object.hasOwn(flowPreviewExamples,name))throw new Error("Variável desconhecida: "+name);
      return "";
    });
    if(remainder.includes("{{")||remainder.includes("}}"))throw new Error("Confira o formato das variáveis: {{nome_da_variavel}}.");
    const text=value.trim();
    if(text!==messageFlowDefaultTexts[key])result[key]=text;
  }
  return result;
}
export function previewMessageFlow(text:string,companyName:string){
  return text.replace(placeholderPattern,(match,name:string)=>name==="empresa_nome" && companyName.trim() ? companyName.trim() : Object.hasOwn(flowPreviewExamples,name) ? flowPreviewExamples[name] : match);
}
