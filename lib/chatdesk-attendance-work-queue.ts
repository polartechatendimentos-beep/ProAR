import {chatQueuePriority,type ChatConversation} from "./chatdesk-local.ts";
import {latestChatInbound} from "./chatdesk-next-action.ts";
export const workPriorityKinds=["urgencia","falha","encaminhamento","sla","retorno","comercial","aguardando"] as const;
export type WorkPriorityKind=typeof workPriorityKinds[number];
const normalized=(value:string)=>value.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
export function attendanceWorkQueue(items:readonly ChatConversation[],companyId:string,now:number,slaExpired:(item:ChatConversation)=>boolean){
 const rows=items.flatMap(chat=>{
  if(chat.companyId!==companyId||chat.channelId||chat.stage==="Concluído")return [];
  const p=chatQueuePriority(chat,now),inbound=latestChatInbound(chat);
  const text=normalized(inbound?.text||""),commercial=p.waiting&&!chat.optOut&&/\b(?:orcamento|quanto custa|qual (?:o |a )?(?:valor|preco)|tenho interesse|gostaria de uma proposta)\b/.test(text)&&!/\b(?:nao quero|sem interesse|cancelar|parar)\b/.test(text);
  const task=chat.followUpTask,lateTask=task?.status==="Pendente"&&Number.isFinite(Date.parse(task.dueAt))&&Date.parse(task.dueAt)<now;
  const kind:WorkPriorityKind|null=p.urgent?"urgencia":p.deliveryIssue?"falha":p.handoff?"encaminhamento":p.waiting&&slaExpired(chat)?"sla":!chat.optOut&&lateTask?"retorno":commercial?"comercial":p.waiting?"aguardando":null;
  return kind?[{phone:chat.phone,name:chat.name||"Contato sem nome",sector:chat.sector,kind,waitingMinutes:p.waitingMinutes}]:[];
 }).sort((a,b)=>workPriorityKinds.indexOf(a.kind)-workPriorityKinds.indexOf(b.kind)||b.waitingMinutes-a.waitingMinutes||a.name.localeCompare(b.name,"pt-BR"));
 const counts=Object.fromEntries(workPriorityKinds.map(kind=>[kind,rows.filter(row=>row.kind===kind).length])) as Record<WorkPriorityKind,number>;
 return {rows,counts};
}
