import {createHash} from "node:crypto";
import {agendaToday} from "../../../../lib/agenda-calendar";
import {NextRequest,NextResponse} from "next/server";
import {GET as getState} from "../../state/route";
import {hasPermission,requirePermission} from "../../../../lib/permissions";
import {candidateQuickSlots,parseQuickSchedule,QuickScheduleInputError} from "../../../../lib/quick-schedule-local";

export const runtime="nodejs";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:NextRequest){
 const access=requirePermission(request,"os.editar");
 if(!access.ok)return reply({error:access.error},access.status);
 if(!access.session.companyId)return reply({error:"Sessão de empresa inválida."},401);
 const raw=await request.text();if(raw.length>12000)return reply({error:"A descrição ficou muito longa. Reduza para até 3.000 caracteres."},413);
 let body:unknown;try{body=JSON.parse(raw)}catch{return reply({error:"Solicitação inválida."},400)}
 const text=body&&typeof body==="object"&&"text" in body&&typeof body.text==="string"?body.text.trim():"";
 if(!text||text.length>3000)return reply({error:"Digite ou transcreva a solicitação (máximo de 3.000 caracteres)."},400);
 try{
  const now=new Date(), result=parseQuickSchedule(text,now), appointment=result.fields.appointment;
  let slots:ReturnType<typeof candidateQuickSlots>=[], checked=false;
  const role=String(access.session.role||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  if(appointment.date&&hasPermission(access.session,"os.visualizar")&&!/^(tecnico|prestador)/i.test(role)){
   // Read the native, permission-projected tenant snapshot. No transport or write is used.
   try{
    const response=await getState(request),data=await response.json(), state=data.state;
    const staff=state?.moduleRecords?.Funcionários;
    if(response.ok&&Number.isSafeInteger(state?._revision)&&Array.isArray(state?.serviceOrders)&&Array.isArray(staff)){
     checked=true;
     slots=candidateQuickSlots(state.serviceOrders,staff,appointment.date,appointment.time,now);
    }
   }catch{/* Interpretation remains usable during an Agenda read failure. */}
  }
  const digest=createHash("sha256").update(JSON.stringify([access.session.companyId,appointment.date||agendaToday(now),text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim()])).digest("hex");
  const requestKey=[digest.slice(0,8),digest.slice(8,12),"4"+digest.slice(13,16),"8"+digest.slice(17,20),digest.slice(20,32)].join("-");
  return reply({...result,slots,checked,requestKey,mode:"local"});
 }catch(error){return error instanceof QuickScheduleInputError?reply({error:error.message},422):reply({error:"Não foi possível interpretar. Revise o texto."},400);}
}
