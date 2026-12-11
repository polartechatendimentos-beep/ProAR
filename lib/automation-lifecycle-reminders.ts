export const reminderBands=["overdue","today","upcoming","blocked","reviewed","inconsistent"] as const;
export type ReminderBand=typeof reminderBands[number];
export function reminderBand(decision:string,daysLeft:number|null,eligible:boolean,sameCustomer:boolean):ReminderBand|null{
 if(!eligible||!sameCustomer)return "inconsistent";
 if(decision==="blocked")return "blocked";
 if(decision==="reviewed")return "reviewed";
 if(decision!=="deferred")return null;
 if(daysLeft===null||!Number.isInteger(daysLeft))return "inconsistent";
 return daysLeft<0?"overdue":daysLeft===0?"today":"upcoming";
}
export const reminderLabels:Record<ReminderBand,string>={overdue:"Revisão atrasada",today:"Revisão hoje",upcoming:"Próxima revisão",blocked:"Contato suspenso",reviewed:"Acompanhamento encerrado",inconsistent:"Vínculo ou situação a conferir"};
