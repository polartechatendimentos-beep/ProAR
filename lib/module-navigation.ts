export const MODULE_TABS:Record<string,string>={dashboard:'Painel inicial',atividades:'Atividades',pendencias:'Central de pendências',agenda:'Agenda',clientes:'Clientes',equipamentos:'Equipamentos',orcamento:'Orçamentos',pdv:'Vendas',contratos:'Licitações',os:'Ordens de serviço',pmoc:'PMOC e conformidade',obras:'Obras',servicos:'Serviços',produtos:'Produtos',estoque:'Estoque',compras:'Compras',fornecedores:'Fornecedores','base-tecnica':'Base Técnica',financeiro:'Financeiro',fiscal:'Fiscal',aprovacoes:'Aprovações',funcionarios:'Funcionários',relatorios:'Relatórios',diagnosticos:'Diagnósticos',integridade:'Integridade do Sistema',configuracoes:'Configurações'};
export function moduleFromSearch(search:string){const tab=new URLSearchParams(search).get('tab')||'dashboard';return (tab==='licitacoes'?'Licitações':MODULE_TABS[tab])||Object.values(MODULE_TABS).find(name=>name===tab)||'Painel inicial';}
export function moduleNavigationUrl(href:string,module:string){const tab=Object.entries(MODULE_TABS).find(([,name])=>name===module)?.[0];if(!tab)return null;const url=new URL(href);if(url.pathname==='/mobile'||url.pathname.startsWith('/mobile/'))return null;if(moduleFromSearch(url.search)!==module&&url.hash.startsWith('#obra-'))url.hash='';if(tab==='dashboard')url.searchParams.delete('tab');else url.searchParams.set('tab',tab);return url.pathname+url.search+url.hash;}
export function canNavigateModule(name:string,user:{role?:string;permissions?:string[]},entitledModules?:string[]){
 const permissions=user.permissions||[];const licensed=!Array.isArray(entitledModules)||entitledModules.includes(name);
 const permitted=user.role==='Administrador'||permissions.includes('*')||permissions.includes(name)||(name==='Atividades'&&permissions.some(p=>/auditoria|atividade|integridade|admin/i.test(p)))||(name==='Fiscal'&&permissions.some(p=>/^fiscal\./i.test(p)))||(name==='Integridade do Sistema'&&permissions.includes('integridade.visualizar'))||(name==='Aprovações'&&(permissions.includes('aprovacoes.visualizar')||permissions.includes('aprovacoes.aprovar')));
 return licensed&&permitted;
}

// The link only appears for a role which can read at least one licensed
// service area used by chatAccess. The Atendimento API remains authoritative.
export function canNavigateAttendance(user:{role?:string;permissions?:string[]},entitledModules?:string[]){
 const permissions=user.permissions||[],admin=user.role==="Administrador"||permissions.includes("*");
 const licensed=(module:string)=>!Array.isArray(entitledModules)||entitledModules.includes(module);
 const candidates:[string,string[]][]=[
  ["Clientes",["clientes.visualizar","Clientes"]],
  ["Ordens de serviço",["os.visualizar","Ordens de Serviço","Ordens de serviço","OS"]],
  ["Financeiro",["financeiro.visualizar","Financeiro"]]
 ];
 return candidates.some(([module,grants])=>licensed(module)&&(admin||grants.some(grant=>permissions.includes(grant))||
  (module==="Ordens de serviço"&&permissions.some(grant=>grant.trim().toLocaleLowerCase("pt-BR")==="ordens de serviço:visualizar"))));
}
