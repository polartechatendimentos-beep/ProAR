// Menu por perfil: os módulos mais usados de cada função ficam fixos no topo;
// os demais ficam em "Todos os módulos", recolhidos por padrão.

const PINNED_BY_PROFILE: { test: RegExp; modules: string[] }[] = [
  { test: /t[eé]cnico/i, modules: ["Painel inicial", "Agenda", "Ordens de serviço", "Equipamentos", "PMOC e conformidade", "Estoque"] },
  { test: /engenheir/i, modules: ["Painel inicial", "Obras", "Ordens de serviço", "PMOC e conformidade", "Equipamentos", "Base Técnica"] },
  { test: /finan|fiscal/i, modules: ["Painel inicial", "Financeiro", "Fiscal", "Compras", "Aprovações", "Relatórios"] },
  { test: /vendedor|comercial/i, modules: ["Painel inicial", "Vendas", "Orçamentos", "Clientes", "Produtos", "Agenda"] },
  { test: /atendimento/i, modules: ["Painel inicial", "Central de pendências", "Agenda", "Ordens de serviço", "Clientes", "Orçamentos"] },
];

const DEFAULT_PINNED = ["Painel inicial", "Central de pendências", "Ordens de serviço", "Agenda", "Clientes", "Financeiro"];

export function pinnedModulesForRole(role?: string): string[] {
  const value = String(role || "");
  return [...(PINNED_BY_PROFILE.find(profile => profile.test.test(value))?.modules ?? DEFAULT_PINNED)];
}

/** Fixos visíveis para o usuário, completando com outros permitidos até `limit` quando algum fixo não é permitido. */
export function sidebarPinned(role: string | undefined, allModules: string[], allowed: (name: string) => boolean, limit = 6): string[] {
  const pinned = pinnedModulesForRole(role).filter(name => allModules.includes(name) && allowed(name));
  for (const name of allModules) {
    if (pinned.length >= limit) break;
    if (!pinned.includes(name) && allowed(name)) pinned.push(name);
  }
  return pinned.slice(0, limit);
}

/** A lista completa abre sozinha quando o módulo aberto não está entre os fixos. */
export function sidebarShowAll(stored: boolean, current: string, pinned: string[]): boolean {
  return stored || !pinned.includes(current);
}


const MENU_ALIASES:Record<string,readonly string[]>={
 "Painel inicial":["inicio","dashboard"],
 "Ordens de serviço":["os","ordem","ordens"],
 "Vendas":["pdv","caixa"],
 "Atendimento":["whatsapp","email","e-mail","crm","central de atendimento"],
 "Base Técnica":["acervo","manual"],
 "PMOC e conformidade":["preventiva","pmoc"],
 "Automação Inteligente":["automacao","fluxos"],
 "Minhas tarefas automáticas":["tarefas"],
};
const menuSearchText=(value:string)=>value.normalize("NFD").replace(/\p{Diacritic}/gu,"").trim().toLowerCase().replace(/\s+/g," ");
/** Local search of names, always filtered by the caller's existing permission check. */
export function sidebarSearchMatches(name:string,query:string):boolean{
 const needle=menuSearchText(query);
 if(!needle)return true;
 const aliases=MENU_ALIASES[name]??[];
 if(needle==="os"||needle==="pdv")return aliases.includes(needle);
 return needle.split(" ").every(token=>[menuSearchText(name),...aliases].some(value=>value.includes(token)));
}
export function sidebarSearch<T extends {name:string}>(items:readonly T[],query:string,allowed:(name:string)=>boolean):T[]{
 return items.filter(item=>allowed(item.name)&&sidebarSearchMatches(item.name,query));
}
