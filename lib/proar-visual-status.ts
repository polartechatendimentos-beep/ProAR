export type ProarVisualTone="cyan"|"violet"|"emerald"|"amber"|"rose"|"neutral";

const accents:Record<string,ProarVisualTone>={
 "Painel inicial":"cyan","Atividades":"cyan","Central de pendências":"amber","Agenda":"cyan","Ordens de serviço":"cyan",
 "Clientes":"emerald","Equipamentos":"emerald","PMOC e conformidade":"emerald","Obras":"amber","Estoque":"amber","Base Técnica":"violet",
 "Orçamentos":"violet","Vendas":"violet","Licitações":"violet","Serviços":"cyan","Produtos":"cyan","Compras":"amber","Fornecedores":"amber",
 "Financeiro":"emerald","Fiscal":"emerald","Aprovações":"amber","Funcionários":"cyan","Relatórios":"violet","Diagnósticos":"violet",
 "Integridade do Sistema":"emerald","Configurações":"neutral",
};

export function moduleVisualTone(name:string):ProarVisualTone { return accents[name]??"neutral"; }

export function orderVisualTone(raw:string):ProarVisualTone {
 const status=String(raw||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 if(/cancelad|arquivad/.test(status))return "neutral";
 if(/inativ[oa]s?/.test(status))return "neutral";
 if(/ativ[oa]s?|concluid|finalizad|faturad|encerrad|pag[oa]s?|recebid/.test(status)&&!/aguard.*fatur/.test(status))return "emerald";
 if(/atrasad|vencid/.test(status))return "rose";
 if(/aguard|pendent|pausad|bloquead/.test(status))return "amber";
 if(/andamento|(?:em |na )rota|a caminho|check.?in|execuc|em atendimento/.test(status))return "violet";
 if(/agendad|programad|confirmad|abert/.test(status))return "cyan";
 return "neutral";
}

// Employment status is not an OS status: inactive and vacation never imply availability.
export function employeeStatusTone(raw:string):ProarVisualTone {
 const status=String(raw||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
 if(status==="ativo"||status==="ativa")return "emerald";
 if(/ferias|afastad/.test(status))return "amber";
 return "neutral";
}
