import {journeyPriority,type JourneyKind} from "./chatdesk-journey-preview.ts";
import {validAgendaDate,shiftAgendaDate} from "./agenda-calendar.ts";
export function journeyPlan(groups:Record<JourneyKind,readonly {phone:string}[]>,selected:JourneyKind|"all",today:string,delay:number){
 if(!validAgendaDate(today)||![0,1,3,7,15,30].includes(delay))return [];
 const due=shiftAgendaDate(today,delay);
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
