import {journeyPriority,type JourneyKind} from "./chatdesk-journey-preview.ts";
import {validAgendaDate,shiftAgendaDate} from "./agenda-calendar.ts";
export function journeyPlan(groups:Record<JourneyKind,readonly {phone:string}[]>,selected:JourneyKind|"all",today:string,delay:number,businessDays=false){
 if(!validAgendaDate(today)||![0,1,3,7,15,30].includes(delay))return [];
 let due=shiftAgendaDate(today,delay);
 if(businessDays){for(let i=0;i<2;i++){const weekday=new Date(due+"T12:00:00Z").getUTCDay();if(weekday!==0&&weekday!==6)break;due=shiftAgendaDate(due,1);}}
 const seen=new Set<string>();
 const plan:{phone:string;kind:JourneyKind;due:string}[]=[];
 for(const kind of journeyPriority){
  if(selected!=="all"&&selected!==kind)continue;
  for(const row of groups[kind]){
   if(!/^\d{10,15}$/.test(row.phone)||seen.has(row.phone))continue;
   seen.add(row.phone);plan.push({phone:row.phone,kind,due});
  }
 }
 return plan;
}
