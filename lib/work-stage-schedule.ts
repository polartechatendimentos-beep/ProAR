const DAY=86400000;
export type WorkQueueEntry={id:string;status:string;common:boolean};
export function workStageQueue(entries:WorkQueueEntry[],stages:readonly string[],completed:string){
 const grouped=new Map<string,WorkQueueEntry[]>();
 for(const entry of entries){if(!entry.id)continue;const list=grouped.get(entry.id)??[];list.push(entry);grouped.set(entry.id,list);}
 const rows=stages.filter(stage=>stage!==completed).map(stage=>({stage,units:0,common:0}));
 let unknown=0,ambiguous=0,done=0,commonDone=0;
 for(const list of grouped.values()){
  const first=list[0];
  if(list.some(entry=>entry.status!==first.status||entry.common!==first.common)){ambiguous++;continue;}
  if(first.status===completed){if(first.common)commonDone++;else done++;continue;}
  const row=rows.find(item=>item.stage===first.status);
  if(!row){unknown++;continue;}
  if(first.common)row.common++;else row.units++;
 }
 return {rows,done,commonDone,unknown,ambiguous};
}
const parseDay=(value:string)=>{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
 const d=Date.parse(value+"T00:00:00Z");return Number.isFinite(d)&&new Date(d).toISOString().slice(0,10)===value?d:null;
};
const isoDay=(value:number)=>new Date(value).toISOString().slice(0,10);
const workDay=(time:number,saturday:boolean)=>{const day=new Date(time).getUTCDay();return day!==0&&(saturday||day!==6);};
export type StageSchedule={ok:true;workDays:number;effectiveStart:string|null;finish:string|null;targetWorkDays:number|null;requiredRate:number|null;targetMet:boolean|null}|{ok:false;error:string};
/** Simulates only the current stage queue, not downstream work or confirmed staff availability. */
export function simulateWorkStage(units:number,rate:number,start:string,target:string,saturday=false):StageSchedule{
 const startTime=parseDay(start),targetTime=target?parseDay(target):null;
 if(!Number.isSafeInteger(units)||units<0||units>100000)return {ok:false,error:"Quantidade de unidades inválida."};
 if(startTime===null||target&&targetTime===null||targetTime!==null&&targetTime<startTime)return {ok:false,error:"Informe datas válidas; a meta não pode preceder o início."};
 if(units===0)return {ok:true,workDays:0,effectiveStart:null,finish:null,targetWorkDays:null,requiredRate:null,targetMet:null};
 if(!Number.isFinite(rate)||rate<=0||rate>1000)return {ok:false,error:"Informe a capacidade de execução em unidades por dia."};
 const workDays=Math.ceil(units/rate);
 if(workDays>2600)return {ok:false,error:"A simulação excede o limite de 2.600 dias úteis. Revise a capacidade."};
 let effective=startTime;
 while(!workDay(effective,saturday))effective+=DAY;
 let cursor=effective,remaining=workDays;
 while(remaining>1){cursor+=DAY;if(workDay(cursor,saturday))remaining--;}
 if(isoDay(cursor).length!==10)return {ok:false,error:"A previsão excede o intervalo de datas."};
 let targetWorkDays:number|null=null,requiredRate:number|null=null,targetMet:boolean|null=null;
 if(targetTime!==null){
  if((targetTime-startTime)/DAY>3660)return {ok:false,error:"A meta excede o intervalo de dez anos da simulação."};
  targetWorkDays=0;for(let day=startTime;day<=targetTime;day+=DAY)if(workDay(day,saturday))targetWorkDays++;
  requiredRate=targetWorkDays>0?Math.ceil(units/targetWorkDays*100)/100:null;
  targetMet=cursor<=targetTime;
 }
 return {ok:true,workDays,effectiveStart:isoDay(effective),finish:isoDay(cursor),targetWorkDays,requiredRate,targetMet};
}
