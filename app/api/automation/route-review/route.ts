import {NextRequest,NextResponse} from "next/server";
import {hasPermission,sessionFromRequest} from "@/lib/permissions";
import {routeContext} from "@/lib/work-route-store";
import {canSeeAllMobileOrders} from "@/lib/mobile-field";
import {RouteError} from "@/lib/work-routes";
import {routeSequence,uniqueRows} from "@/lib/automation-route-review";
import {financeDay} from "@/lib/automation-finance-overview";
import type {ErpState} from "@/lib/operational-ledger";

export const runtime="nodejs";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 const session=sessionFromRequest(request);
 if(!session)return reply({error:"Sessão inválida."},401);
 if(!hasPermission(session,"os.visualizar")||!canSeeAllMobileOrders(session))return reply({error:"A consulta de rotas exige acesso de gestão às ordens."},403);
 const employeeId=request.nextUrl.searchParams.get("employeeId"),day=request.nextUrl.searchParams.get("day");
 if((employeeId!==null||day!==null)&&(!employeeId||employeeId.length>200||employeeId.trim()!==employeeId||!financeDay(day)))return reply({error:"Informe o colaborador e uma data válida."},400);
 try{
  const {state}=await routeContext(session);
  const s=state as ErpState, staff=s.moduleRecords?.Funcionários??[];
  const employees=uniqueRows(staff).filter(e=>e.status==="Ativo").map(e=>({id:String(e.id),name:typeof e.name==="string"?e.name.slice(0,150):String(e.id)})).sort((a,b)=>a.name.localeCompare(b.name,"pt-BR"));
  if(!employeeId||!day)return reply({employees});
  if(!employees.some(e=>e.id===employeeId))return reply({error:"Colaborador ativo não confirmado."},404);
  return reply({route:routeSequence(staff,s.serviceOrders??[],employeeId,day)});
 }catch(e){return e instanceof RouteError?reply({error:e.message},e.status):reply({error:"Não foi possível consultar a rota. Tente novamente."},503);}
}
