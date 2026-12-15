import {validAgendaDate} from "./agenda-calendar.ts";
export const journeyDefaults={delay:1,time:"09:00",dailyLimit:20,businessDays:true,excludedDates:[] as string[]};
export function journeyPreferences(value:unknown){
 const row=value&&typeof value==="object"?value as Record<string,unknown>:{};
 return {delay:typeof row.delay==="number"&&[0,1,3,7,15,30].includes(row.delay)?row.delay:1,time:typeof row.time==="string"&&/^(08|09|10|11|13|14|15|16|17):00$/.test(row.time)?row.time:"09:00",dailyLimit:typeof row.dailyLimit==="number"&&[0,5,10,20,50].includes(row.dailyLimit)?row.dailyLimit:20,businessDays:typeof row.businessDays==="boolean"?row.businessDays:true,excludedDates:Array.isArray(row.excludedDates)?[...new Set(row.excludedDates.filter((day):day is string=>typeof day==="string"&&validAgendaDate(day)))].sort().slice(0,60):[]};
}
