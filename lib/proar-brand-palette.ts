export const brandTones = ["hortela","verde-agua","turquesa-claro","azul-turquesa","azul-petroleo","azul-viridiano","azul-oceano","azul-marinho","azul-indigo","azul-marinho-escuro","ambar","violeta","cobre","rosa","esmeralda"] as const;
export type BrandTone = typeof brandTones[number];

const moduleBrands = new Map<string,BrandTone>(Object.entries<BrandTone>({
 "Painel inicial":"azul-oceano","Atividades":"azul-indigo","Central de pendências":"ambar",
 "Agenda":"violeta","Ordens de serviço":"azul-turquesa","Clientes":"verde-agua","Equipamentos":"azul-viridiano",
 "PMOC e conformidade":"turquesa-claro","Obras":"cobre","Estoque":"ambar","Base Técnica":"esmeralda",
 "Orçamentos":"violeta","Vendas":"azul-indigo","Licitações":"azul-marinho","Serviços":"turquesa-claro",
 "Produtos":"hortela","Compras":"azul-petroleo","Fornecedores":"cobre","Financeiro":"hortela",
 "Fiscal":"esmeralda","Aprovações":"cobre","Funcionários":"azul-marinho-escuro","Relatórios":"violeta",
 "Diagnósticos":"rosa","Integridade do Sistema":"verde-agua","Configurações":"rosa",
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
