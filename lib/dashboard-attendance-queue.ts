export type DashboardAttendanceQueue = {day:string; total:number; complete:boolean};
export function readDashboardAttendanceQueue(day:unknown, queue:unknown):DashboardAttendanceQueue|null {
 if(typeof day!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!queue||typeof queue!=="object")return null;
 const {waiting,complete}=queue as {waiting?:unknown;complete?:unknown};
 if(typeof waiting!=="number"||!Number.isInteger(waiting)||waiting<0)return null;
 return {day,total:waiting,complete:complete===true};
}
export function dashboardAttendanceQueueLabel(queue:DashboardAttendanceQueue|null, today:string,error:boolean){
 if(queue?.day===today){
   if(queue.complete)return `${queue.total} conversa(s) sem resposta`;
   return queue.total>0?`Pelo menos ${queue.total} aguardando • consulta parcial`:"Fila parcialmente consultada • total indisponível";
 }
 return error?"Fila do WhatsApp indisponível • conferir":"Conferindo fila do WhatsApp…";
}
