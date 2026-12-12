export const brandTones = ["hortela","verde-agua","turquesa-claro","azul-turquesa","azul-petroleo","azul-viridiano","azul-oceano","azul-marinho","azul-indigo","azul-marinho-escuro","ambar","violeta","cobre","rosa","esmeralda"] as const;
export type BrandTone = typeof brandTones[number];

const moduleBrands = new Map<string,BrandTone>(Object.entries<BrandTone>({
 "Painel inicial":"azul-oceano","Atividades":"azul-turquesa","Central de pendências":"azul-marinho",
 "Agenda":"turquesa-claro","Ordens de serviço":"azul-turquesa","Clientes":"hortela","Equipamentos":"azul-viridiano",
 "PMOC e conformidade":"verde-agua","Obras":"cobre","Estoque":"ambar","Base Técnica":"azul-marinho",
 "Orçamentos":"azul-indigo","Vendas":"azul-indigo","Licitações":"violeta","Serviços":"azul-turquesa",
 "Produtos":"azul-viridiano","Compras":"azul-petroleo","Fornecedores":"azul-petroleo","Financeiro":"esmeralda",
 "Fiscal":"azul-viridiano","Aprovações":"azul-marinho","Funcionários":"rosa","Relatórios":"azul-indigo",
 "Diagnósticos":"azul-marinho","Integridade do Sistema":"azul-viridiano","Configurações":"azul-marinho-escuro",
 "Atendimento":"azul-turquesa","Atendimentos":"azul-turquesa","CRM":"hortela","Prospecção IA":"azul-viridiano","Ações no sistema":"azul-petroleo",
 "Automações":"azul-indigo","E-mail":"azul-oceano",
 "Lembretes":"ambar","Assistente local":"violeta","Conexão":"verde-agua","Marketing":"rosa",
}));
export const moduleBrandTone=(name:string) => moduleBrands.get(name);
export const fieldBrandModules={
 inicio:"Painel inicial",agenda:"Agenda",ordens:"Ordens de serviço",
 central:"Central de pendências",acervo:"Base Técnica",mais:"Configurações",
} as const;
