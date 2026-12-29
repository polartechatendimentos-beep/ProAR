/** Visual-only labels: no permissions, transitions or save logic. */
export const orderDetailAreas=["Ordem","Comunicação","Execução","PMOC","Contratos","Retornos","Relatórios"] as const;
export const orderWorkspaceTabs=["Resumo","Serviços","Equipamentos","Diagnóstico","Fotos","Histórico","Financeiro","Docs"] as const;
const accents:Record<string,string>={Ordem:"cyan",Comunicação:"blue",Execução:"emerald",PMOC:"amber",Contratos:"violet",Retornos:"amber",Relatórios:"blue",Resumo:"cyan",Serviços:"emerald",Equipamentos:"blue",Diagnóstico:"violet",Fotos:"amber",Histórico:"blue",Financeiro:"emerald",Docs:"neutral"};
export const orderSectionTone=(name:string)=>accents[name]||"neutral";
export function orderMobileStatusTone(status:string){
 const value=String(status||"").normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
 if(/atrasad|vencid|cancelad|bloquead/.test(value))return "rose";
 if(/aguard|penden|reagend|pausad/.test(value))return "amber";
 if(/agendad|programad|confirmad|concluid|finalizad|faturad/.test(value))return "emerald";
 if(/andamento|rota|execuc|atendimento/.test(value))return "violet";
 return "neutral";
}
