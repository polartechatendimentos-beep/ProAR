import type {crmConversionReport} from "./chatdesk-crm-report.ts";
type Report=ReturnType<typeof crmConversionReport>;
export function crmAdviceMetrics(r:Report){
 return {quotes:r.crmQuotes,converted:r.converted,openWithoutLink:r.openWithoutLink,closedWithoutLink:r.closedWithoutLink,excluded:r.excluded,unpriced:r.unpriced,ambiguousLinks:r.ambiguousLinks,unlinkedConvertedStatus:r.unlinkedConvertedStatus};
}
export function crmLocalAdvice(r:ReturnType<typeof crmAdviceMetrics>){
 const list:{title:string;detail:string}[]=[];
 if(r.excluded||r.ambiguousLinks||r.unlinkedConvertedStatus)list.push({title:"Revisar integridade comercial",detail:"Conferir cadastros excluídos, vínculos ambíguos e situações de conversão sem vínculo confirmado antes de usar indicadores."});
 if(r.unpriced)list.push({title:"Completar valores",detail:"Conferir propostas sem preço válido antes de negociar ou calcular indicadores monetários."});
 if(r.openWithoutLink)list.push({title:"Conferir oportunidades sem vínculo",detail:"Revisar situação, retorno e consentimento na fila CRM. A ausência de vínculo não prova que a negociação continua aberta."});
 if(r.closedWithoutLink)list.push({title:"Revisar encerramentos",detail:"Conferir causas registradas de encerramento antes de avaliar melhorias comerciais."});
 if(!r.quotes)list.push({title:"Conferir cobertura do CRM",detail:"Nenhum orçamento CRM elegível na consulta. Não conclui ausência de oportunidades."});
 return list;
}
