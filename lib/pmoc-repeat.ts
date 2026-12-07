import { nextPmocDate, type PmocPlan } from "./technical-compliance.ts";

type Row = Record<string, unknown>;
const norm=(value:unknown)=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
function interval(value:unknown):{periodicity:PmocPlan["periodicity"];customDays?:number;approxDays:number}|undefined{
 const text=norm(value);
 if(!text)return undefined;
 if(/anual|1\s*ano|12\s*mes/.test(text))return {periodicity:"Anual",approxDays:365};
 if(/semestral|6\s*mes/.test(text))return {periodicity:"Semestral",approxDays:183};
 if(/trimestral|3\s*mes/.test(text))return {periodicity:"Trimestral",approxDays:92};
 if(/bimestral|2\s*mes/.test(text))return {periodicity:"Bimestral",approxDays:61};
 if(/mensal|1\s*mes/.test(text))return {periodicity:"Mensal",approxDays:31};
 const days=text.match(/(\d{1,4})\s*(?:dia|dias|d)\b/);
 if(days){const value=Number(days[1]);if(value>=1&&value<=3660)return {periodicity:"Personalizada",customDays:value,approxDays:value};}
 const months=text.match(/(\d{1,2})\s*(?:mes|meses)\b/);
 if(months){const value=Number(months[1]);if(value>=1&&value<=120)return {periodicity:"Personalizada",customDays:value*30,approxDays:value*30};}
 if(/semanal|cada 7 dias|1 semana/.test(text))return {periodicity:"Personalizada",customDays:7,approxDays:7};
 if(/quinzenal|cada 15 dias/.test(text))return {periodicity:"Personalizada",customDays:15,approxDays:15};
 return undefined;
}
function localDate(date:Date){
 return new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(date);
}
export function nextPmocRepeatDate(order:Row,completedAt:Date):string|undefined{
 if(order.pmocRepeatEnabled!==true)return undefined;
 const pmoc=order.pmoc&&typeof order.pmoc==="object"?order.pmoc as Row:{};
 const tasks=Array.isArray(pmoc.plan)?pmoc.plan.filter((item):item is Row=>Boolean(item&&typeof item==="object")):[];
 const intervals=tasks.map(item=>interval(item.periodicity)).filter((item):item is NonNullable<typeof item>=>Boolean(item)).sort((a,b)=>a.approxDays-b.approxDays);
 const selected=intervals[0];
 if(!selected)return undefined;
 const client=String(order.client||"").trim();
 if(!client)return undefined;
 const date=localDate(completedAt);
 const plan:PmocPlan={id:String(order.id||"pmoc"),client,startsAt:date,lastServiceAt:date,periodicity:selected.periodicity,equipmentIds:Array.isArray(order.equipmentIds)?order.equipmentIds.map(String):[],...(selected.customDays?{customDays:selected.customDays}:{})};
 return nextPmocDate(plan);
}
export function createNextPmocServiceOrder(order:Row,orders:readonly Row[],now=new Date()):Row|undefined{
 const due=nextPmocRepeatDate(order,now);
 if(!due)return undefined;
 const completedAt=String(now.toISOString());
 const cycleKey=String(order.id)+":"+completedAt;
 if(orders.some(item=>item.pmocCycleKey===cycleKey))return undefined;
 let max=15499;
 for(const item of orders){
  const match=String(item.id||"").match(/^#?OS-(\d+)$/i);
  if(match)max=Math.max(max,Number(match[1]));
 }
 const id="#OS-"+String(max+1).padStart(5,"0");
 const pmoc=order.pmoc&&typeof order.pmoc==="object"?order.pmoc as Row:undefined;
 return {
  id,client:String(order.client),customerId:order.customerId,unit:order.unit,unitId:order.unitId,sector:order.sector,sectorId:order.sectorId,
  room:order.room,roomId:order.roomId,address:order.address,service:String(order.service||"Manutenção preventiva PMOC"),
  status:"Aberta",tone:"blue",date:due,time:"",tech:"",employeeId:undefined,techId:undefined,
  request:"OS preventiva gerada automaticamente após a conclusão de "+String(order.id)+". Confirmar disponibilidade, equipe e horário antes de avisar o cliente.",
  equipmentIds:Array.isArray(order.equipmentIds)?order.equipmentIds:[],pmoc,pmocRepeatEnabled:true,pmocExecutions:[],
  sourcePmocOrderId:String(order.id),pmocCycleKey:cycleKey,createdAt:completedAt,
  whatsappUpdatesEnabled:false,whatsappAppointmentReminderEnabled:false,whatsappStatusUpdatesEnabled:false,whatsappConsent:false,
 };
}

function completed(value:unknown){
 return /conclu[ií]da|finalizad|encerrad|faturad/i.test(String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,""));
}
export function appendCompletedPmocRepeats(current:Row|null|undefined,merged:Row,now=new Date()):Row{
 const previous=Array.isArray(current?.serviceOrders)?current!.serviceOrders as Row[]:[];
 const orders=Array.isArray(merged.serviceOrders)?[...(merged.serviceOrders as Row[])]:[];
 let created=0;
 for(let index=0;index<orders.length;index++){
  const order=orders[index];
  const before=previous.find(item=>item.id===order.id);
  if(!before||completed(before.status)||!completed(order.status)||order.pmocRepeatEnabled!==true)continue;
  if(orders.some(item=>item.sourcePmocOrderId===order.id))continue;
  const next=createNextPmocServiceOrder(order,orders,now);
  if(!next)continue;
  orders[index]={...order,pmocNextOrderId:next.id,pmocNextVisitDate:next.date};
  orders.unshift(next);created++;
  index++;
 }
 return created?{...merged,serviceOrders:orders}:merged;
}
