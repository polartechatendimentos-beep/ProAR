export const brandTones = ["hortela","verde-agua","turquesa-claro","azul-turquesa","azul-petroleo","azul-viridiano","azul-oceano","azul-marinho","azul-indigo","azul-marinho-escuro","ambar","violeta","cobre","rosa","esmeralda"] as const;
export type BrandTone = typeof brandTones[number];

const moduleBrands = new Map<string,BrandTone>(Object.entries<BrandTone>({
 "Painel inicial":"azul-oceano","Atividades":"azul-indigo","Central de pendências":"ambar",
 "Agenda":"turquesa-claro","Ordens de serviço":"azul-turquesa","Clientes":"hortela","Equipamentos":"azul-viridiano",
 "PMOC e conformidade":"verde-agua","Obras":"cobre","Estoque":"ambar","Base Técnica":"azul-marinho",
 "Orçamentos":"violeta","Vendas":"azul-indigo","Licitações":"violeta","Serviços":"turquesa-claro",
 "Produtos":"hortela","Compras":"azul-petroleo","Fornecedores":"cobre","Financeiro":"esmeralda",
 "Fiscal":"esmeralda","Aprovações":"cobre","Funcionários":"rosa","Relatórios":"violeta",
 "Diagnósticos":"rosa","Integridade do Sistema":"verde-agua","Configurações":"azul-marinho-escuro",
 "Atendimento":"azul-turquesa","Atendimentos":"azul-turquesa","CRM":"hortela","Prospecção IA":"azul-viridiano","Ações no sistema":"azul-petroleo",
 "Automações":"azul-indigo","E-mail":"azul-oceano",
 "Lembretes":"ambar","Assistente local":"violeta","Conexão":"verde-agua","Marketing":"rosa",
}));
export const moduleBrandTone=(name:string) => moduleBrands.get(name);
export const fieldBrandModules={
 inicio:"Painel inicial",agenda:"Agenda",ordens:"Ordens de serviço",
 central:"Central de pendências",acervo:"Base Técnica",mais:"Configurações",
} as const;
/** App de campo: cada aba do menu de baixo com uma cor própria, para reconhecer de relance. */
export const fieldNavBrand: Record<keyof typeof fieldBrandModules, BrandTone> = {
 inicio:"azul-oceano",agenda:"violeta",ordens:"azul-turquesa",
 central:"ambar",acervo:"esmeralda",mais:"rosa",
};
