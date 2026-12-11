export const operationalGroups=["operations","relationship","campaigns"] as const;
export type OperationalGroup=typeof operationalGroups[number];
export const priorityCatalog=[
 {code:"outbound_uncertain",group:"operations",label:"Envios sem confirmação",description:"Conferir recebimento no destino antes de reenviar.",href:"/automacoes/gestao"},
 {code:"rpa_expired_lease",group:"operations",label:"Reservas RPA expiradas",description:"Conferir execução e situação antes de recuperar a tarefa.",href:"/automacoes/rpa"},
 {code:"overdue_tasks",group:"operations",label:"Tarefas com SLA vencido",description:"Revisar atribuições e prazos.",href:"/automacoes/minhas-tarefas"},
 {code:"delayed_processes",group:"operations",label:"Processos atrasados",description:"Conferir o processamento da fila.",href:"/automacoes"},
 {code:"review_due",group:"relationship",label:"Retornos com revisão até hoje",description:"Conferir o acompanhamento antes de qualquer contato.",href:"/automacoes/relacionamento"},
 {code:"unlinked",group:"relationship",label:"Registros com vínculo ou situação a conferir",description:"Regularizar o cadastro na origem.",href:"/automacoes/relacionamento"},
 {code:"low_feedback",group:"relationship",label:"Avaliações 1–2 nos últimos 90 dias",description:"Revisar a experiência registrada; não representa perda de cliente.",href:"/automacoes/relacionamento"},
 {code:"campaign_review",group:"campaigns",label:"Campanhas em revisão",description:"Conferir conteúdo e segmentação antes de aprovar.",href:"/atendimento"},
 {code:"campaign_due",group:"campaigns",label:"Conferências de público vencidas ou de hoje",description:"Verificar público elegível; não corresponde a disparos.",href:"/atendimento"},
 {code:"campaign_blocked",group:"campaigns",label:"Conferências de público bloqueadas",description:"Revisar a integridade dos dados e consentimentos.",href:"/atendimento"},
] as const;
export type PriorityCode=typeof priorityCatalog[number]["code"];
export type Counts=Partial<Record<PriorityCode,number>>;
export function operationalPriorities(counts:Counts,available:OperationalGroup[]){
 return priorityCatalog.filter(item=>available.includes(item.group)&&Number.isSafeInteger(counts[item.code])&&Number(counts[item.code])>0).map(item=>({...item,total:counts[item.code]!}));
}
export function campaignPriorityCounts(campaigns:readonly {status:string;check?:{status:string;scheduledAt?:string}}[],now:number):Counts{
 if(!Number.isFinite(now))throw Error("Data inválida.");
 let review=0,due=0,blocked=0;
 for(const c of campaigns){if(c.status==="review")review++;if(c.status!=="approved")continue;if(c.check?.status==="blocked")blocked++;if(c.check?.status==="scheduled"){const at=Date.parse(c.check.scheduledAt||"");if(!Number.isFinite(at))throw Error("Conferência inconsistente.");if(at<=now)due++;}}
 return {campaign_review:review,campaign_due:due,campaign_blocked:blocked};
}
