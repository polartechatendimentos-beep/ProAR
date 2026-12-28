type Row=Record<string,unknown>;
export type AgendaEditSnapshot={date:string;time:string;tech:string;address:string;duration:string;status:string};
export type AgendaEditEvent={before:AgendaEditSnapshot;after:AgendaEditSnapshot;at:string;by:string};
export function agendaEditSnapshot(row:Row):AgendaEditSnapshot{
 return {date:String(row.date||""),time:String(row.time||""),tech:String(row.tech||""),address:String(row.address||""),duration:String(row.estimatedDurationMinutes||row.durationMinutes||120),status:String(row.status||"")};
}
export function agendaEditHistory(before:Row,after:Row,at:string,by:string):AgendaEditEvent[]{
 const history=Array.isArray(before.agendaEditHistory)?before.agendaEditHistory as AgendaEditEvent[]:[];
 const a=agendaEditSnapshot(before),b=agendaEditSnapshot(after);
 if(JSON.stringify(a)===JSON.stringify(b))return history;
 return [...history,{before:a,after:b,at,by}].slice(-20);
}
/** Restore fills the editor, never persists or bypasses a new conflict check. */
export function restorableAgendaEdit(row:Row):AgendaEditEvent|undefined{
 if(row.checkInAt||row.checkOutAt||!/^(Agendada|Aberta|Rascunho)$/.test(String(row.status)))return;
 const event=Array.isArray(row.agendaEditHistory)?row.agendaEditHistory.at(-1) as AgendaEditEvent|undefined:undefined;
 if(!event||JSON.stringify(event.after)!==JSON.stringify(agendaEditSnapshot(row))||!event.before||!/^(Agendada|Aberta|Rascunho)$/.test(event.before.status))return;
 return event;
}
