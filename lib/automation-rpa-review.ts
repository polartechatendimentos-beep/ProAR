export type RpaReviewJob={id:string;status:string;attempts:number;waitingPredecessor?:boolean;canRecover?:boolean;replacementId?:string};
export type RpaReviewKind="approval"|"recoverable"|"failure"|"waiting"|"running"|"closed"|"unknown";
export const rpaReviewLabels:Record<RpaReviewKind,string>={approval:"Aguardando aprovação",recoverable:"Falha com recuperação disponível",failure:"Falha a conferir",waiting:"Em fila / dependência",running:"Em execução",closed:"Concluída ou cancelada",unknown:"Estado inconsistente"};
export function rpaReviewKind(j:RpaReviewJob):RpaReviewKind{
 if(!Number.isInteger(j.attempts)||j.attempts<0||j.attempts>3)return "unknown";
 switch(j.status){
  case "awaiting_approval":return "approval";
  case "failed":return j.canRecover&&!j.replacementId?"recoverable":"failure";
  case "queued":return "waiting";
  case "running":return "running";
  case "succeeded":case "cancelled":return "closed";
  default:return "unknown";
 }
}
export function rpaReviewSummary(jobs:readonly RpaReviewJob[]){
 const counts:Record<RpaReviewKind,number>={approval:0,recoverable:0,failure:0,waiting:0,running:0,closed:0,unknown:0};
 for(const j of jobs)counts[rpaReviewKind(j)]++;
 return counts;
}
