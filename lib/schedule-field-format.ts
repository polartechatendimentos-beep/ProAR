import {validAgendaDate} from "./agenda-calendar.ts";
export type ScheduleFieldKind="date"|"time";
export function displayScheduleValue(value:string,kind:ScheduleFieldKind):string{
 if(kind==="time")return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)?value:"";
 return validAgendaDate(value)?value.split("-").reverse().join("/"):"";
}
/** Interpret typed Brazilian format, never ambiguous US month/day order. ISO paste is explicit. */
export function maskScheduleValue(raw:string,kind:ScheduleFieldKind):string{
 if(kind==="date"&&/^\d{4}-\d{2}-\d{2}$/.test(raw))return raw.split("-").reverse().join("/");
 const digits=raw.replace(/\D/g,"").slice(0,kind==="date"?8:4);
 if(kind==="time")return digits.length>2?digits.slice(0,2)+":"+digits.slice(2):digits;
 return digits.length>4?digits.slice(0,2)+"/"+digits.slice(2,4)+"/"+digits.slice(4):digits.length>2?digits.slice(0,2)+"/"+digits.slice(2):digits;
}
export function parseScheduleValue(draft:string,kind:ScheduleFieldKind):string{
 if(kind==="time")return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(draft)?draft:"";
 if(!/^\d{2}\/\d{2}\/\d{4}$/.test(draft))return "";
 const iso=draft.split("/").reverse().join("-");
 return validAgendaDate(iso)?iso:"";
}
