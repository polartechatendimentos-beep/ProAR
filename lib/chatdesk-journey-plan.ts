import {journeyPriority,type JourneyKind} from "./chatdesk-journey-preview.ts";
import {validAgendaDate,shiftAgendaDate} from "./agenda-calendar.ts";
export function journeyPlan(groups:Record<JourneyKind,readonly {phone:string}[]>,selected:JourneyKind|"all",today:string,delay:number,businessDays=false,excludedDates:readonly string[]=[],dailyLimit=0){
 if(![0,5,10,20,50].includes(dailyLimit))return [];
 if(!validAgendaDate(today)||![0,1,3,7,15,30].includes(delay))return [];
 let due=shiftAgendaDate(today,delay);
 const excluded=new Set(excludedDates.filter(validAgendaDate));
 const blocked=(day:string)=>excluded.has(day)||(businessDays&&[0,6].includes(new Date(day+"T12:00:00Z").getUTCDay()));
 for(let i=0;i<366&&blocked(due);i++)due=shiftAgendaDate(due,1);
 if(blocked(due))return [];
 const seen=new Set<string>();
 const plan:{phone:string;kind:JourneyKind;due:string}[]=[];
 for(const kind of journeyPriority){
  if(selected!=="all"&&selected!==kind)continue;
  for(const row of groups[kind]){
   if(!/^\d{10,15}$/.test(row.phone)||seen.has(row.phone))continue;
   if(dailyLimit&&plan.length>0&&plan.length%dailyLimit===0){due=shiftAgendaDate(due,1);for(let i=0;i<366&&blocked(due);i++)due=shiftAgendaDate(due,1);if(blocked(due))return plan;}
   seen.add(row.phone);plan.push({phone:row.phone,kind,due});
  }
 }
 return plan;
}
