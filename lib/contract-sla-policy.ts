/**
 * V80 — cálculo automático do prazo contratual e escalonamento.
 * Fuso fixo UTC−03:00 (Brasília, sem horário de verão desde 2019). O calendário útil
 * considera segunda a sexta, 08:00–18:00, e feriados nacionais (fixos e móveis).
 * Datas locais e pausas contratuais encerradas só entram quando informadas pela gestão.
 */
export type SlaCalendar="continuous"|"business";
export type SlaPolicy={
 hours:number;
 calendar:SlaCalendar;
 localHolidays?:string[];
 pause?:{startAt:string;endAt:string};
};
const dayPattern=/^\d{4}-\d{2}-\d{2}$/;
const instantPattern=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const strictIso=(value:unknown,pattern:RegExp,suffix="")=>{
 if(typeof value!=="string"||!pattern.test(value))return false;
 const epoch=Date.parse(value+suffix);
 return Number.isFinite(epoch)&&new Date(epoch).toISOString()===value+suffix;
};
export const validContractLocalHoliday=(value:unknown)=>strictIso(value,dayPattern,"T00:00:00.000Z");
export const businessDay={startHour:8,endHour:18} as const;
const offsetMs=3*3600000;
const pad=(n:number)=>String(n).padStart(2,"0");

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher), base dos feriados móveis. */
export function easterSunday(year:number){
 const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451);
 const month=Math.floor((h+l-7*m+114)/31),day=((h+l-7*m+114)%31)+1;
 return `${year}-${pad(month)}-${pad(day)}`;
}
const shift=(iso:string,days:number)=>new Date(Date.parse(iso+"T00:00:00Z")+days*86400000).toISOString().slice(0,10);
export function nationalHolidays(year:number){
 const easter=easterSunday(year);
 const fixed=["01-01","04-21","05-01","09-07","10-12","11-02","11-15","12-25",...(year>=2024?["11-20"]:[])].map(d=>`${year}-${d}`);
 // Carnaval (segunda e terça) e Corpus Christi são pontos facultativos nacionais, mas usuais em contratos de manutenção.
 return new Set([...fixed,shift(easter,-48),shift(easter,-47),shift(easter,-2),shift(easter,60)]);
}
const holidayCache=new Map<number,Set<string>>();
export function isBusinessDate(date:string){
 const year=Number(date.slice(0,4)),weekday=new Date(date+"T12:00:00Z").getUTCDay();
 if(!holidayCache.has(year))holidayCache.set(year,nationalHolidays(year));
 return weekday!==0&&weekday!==6&&!holidayCache.get(year)!.has(date);
}

export function validSlaPolicy(value:unknown):value is SlaPolicy{
 if(!value||typeof value!=="object"||Array.isArray(value))return false;
 const p=value as SlaPolicy;
 if(!Number.isInteger(p.hours)||p.hours<1||p.hours>2160||(p.calendar!=="continuous"&&p.calendar!=="business"))return false;
 if(p.localHolidays!==undefined&&(!Array.isArray(p.localHolidays)||p.localHolidays.length>60||
   p.localHolidays.some(d=>!validContractLocalHoliday(d))||new Set(p.localHolidays).size!==p.localHolidays.length||
   (p.calendar==="continuous"&&p.localHolidays.length>0)))return false;
 if(p.pause!==undefined){
  const pause=p.pause;
  if(!pause||typeof pause!=="object"||!strictIso(pause.startAt,instantPattern)||!strictIso(pause.endAt,instantPattern)||pause.startAt>=pause.endAt)return false;
 }
 return true;
}

/** Due instant, excluding only the intersection with the authorized pause. */
export function computeSlaDue(start:string,policy:SlaPolicy){
 const begin=Date.parse(start);
 if(!Number.isFinite(begin)||!validSlaPolicy(policy))throw new Error("Política de prazo inválida.");
 const hour=3600000, target=policy.hours*hour;
 const pauseStart=policy.pause?Date.parse(policy.pause.startAt):Infinity;
 const pauseEnd=policy.pause?Date.parse(policy.pause.endAt):-Infinity;
 if(policy.calendar==="continuous"){
  const due=begin+target;
  return new Date(pauseStart<due&&pauseEnd>begin?due+pauseEnd-Math.max(begin,pauseStart):due).toISOString();
 }
 const localHolidays=new Set(policy.localHolidays);
 let remaining=target,local=begin-offsetMs;
 for(let guard=0;guard<4000&&remaining>0;guard++){
  const date=new Date(local).toISOString().slice(0,10),dayStart=Date.parse(date+"T00:00:00Z");
  const open=dayStart+businessDay.startHour*hour,close=dayStart+businessDay.endHour*hour;
  const nextDay=dayStart+86400000+businessDay.startHour*hour;
  if(!isBusinessDate(date)||localHolidays.has(date)||local>=close){local=nextDay;continue;}
  local=Math.max(local,open);
  const pauseFrom=pauseStart-offsetMs,pauseTo=pauseEnd-offsetMs;
  for(const [from,to] of [[local,Math.min(close,pauseFrom)],[Math.max(local,pauseTo),close]]){
   // With no pause, count the window once.
   if(to<=from)continue;
   const used=Math.min(remaining,to-from);
   remaining-=used;
   if(remaining===0)return new Date(from+used+offsetMs).toISOString();
   if(!policy.pause)break;
  }
  local=nextDay;
 }
 throw new Error("Prazo fora do intervalo suportado.");
}

export type SlaEscalation={level:0|1|2|3;label:string;action:string};
const escalations:SlaEscalation[]=[
 {level:0,label:"No prazo",action:"Acompanhar"},
 {level:1,label:"Alerta de prazo",action:"Confirmar agenda e técnico"},
 {level:2,label:"Prazo vencido",action:"Escalar ao supervisor"},
 {level:3,label:"Vencido há mais de 24 h ou com ocorrência aberta",action:"Escalar à gestão e comunicar o cliente"},
];
/**
 * Escalonamento consultivo: classifica, mas não envia mensagens nem altera a OS.
 * Alerta quando restam até 25% da janela ou 4 h (o que vier antes).
 */
export function slaEscalation(input:{state:string;dueAt:string|null;startAt?:string|null;openIncidents?:number},now:string):SlaEscalation|null{
 if(!input.dueAt||!["scheduled","due","overdue"].includes(input.state))return null;
 const due=Date.parse(input.dueAt),current=Date.parse(now);
 if(!Number.isFinite(due)||!Number.isFinite(current))return null;
 if(current>due)return escalations[current-due>86400000||(input.openIncidents||0)>0?3:2];
 const start=input.startAt?Date.parse(input.startAt):NaN,window=Number.isFinite(start)&&start<due?due-start:NaN;
 const threshold=Math.max(4*3600000,Number.isFinite(window)?window*0.25:0);
 return escalations[due-current<=threshold?1:0];
}

export const formatBrasilia=(iso:string)=>{const t=Date.parse(iso);if(!Number.isFinite(t))return "";const d=new Date(t-offsetMs).toISOString();return `${d.slice(8,10)}/${d.slice(5,7)}/${d.slice(0,4)} ${d.slice(11,16)}`;};
