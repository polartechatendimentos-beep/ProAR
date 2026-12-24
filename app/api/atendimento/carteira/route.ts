import {NextRequest,NextResponse} from "next/server";
import {GET as getState} from "../../state/route";
import {chatAccess} from "../../../../lib/chatdesk-store";
import {hasPermission} from "../../../../lib/permissions";
import {assertActiveWhatsAppCompany} from "../../../../lib/evolution-tenant";
import {isWhatsAppContactBlocked} from "../../../../lib/whatsapp-channel-optout";
import {agendaToday} from "../../../../lib/agenda-calendar";
import {customerReturnPortfolio,filterReturnPortfolio,returnKinds,returnPriorities,type ReturnKind,type ReturnPriority} from "../../../../lib/customer-return-portfolio";
import type {ActionState} from "../../../../lib/chatdesk-actions";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const PAGE=40;
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
class PortfolioError extends Error{status:number;constructor(message:string,status=409){super(message);this.status=status;}}
type Access=NonNullable<ReturnType<typeof chatAccess>>;

function expectedStateCompany(access:Access){
 // Mesma resolução de apelido usada por /api/state e pelo funil do CRM.
 const slug=String(process.env.PROAR_PRIMARY_COMPANY_SLUG||"polartech").trim().toLowerCase();
 const canonical=String(process.env.PROAR_PRIMARY_COMPANY_ID||"polartech-principal").replace(/[^a-z0-9_-]/gi,"").slice(0,80)||"polartech-principal";
 return String(access.session.companySlug||"").trim().toLowerCase()===slug?canonical:access.companyId;
}
async function operationalState(request:NextRequest,access:Access):Promise<ActionState>{
 const response=await getState(request);
 if(!response.ok)throw new PortfolioError("Base de clientes indisponível.",503);
 const body=await response.json(),state=body.state as (ActionState&{_companyId?:string})|null;
 const expected=expectedStateCompany(access);
 if(body.canonicalCompanyId!==expected||(state?._companyId&&state._companyId!==expected))throw new PortfolioError("Base operacional de outra empresa.",403);
 if(!state||!Array.isArray(state.customers)||!Array.isArray(state.serviceOrders)||!state.moduleRecords||typeof state.moduleRecords!=="object")throw new PortfolioError("Base de clientes ainda não disponível. Atualize o ERP.",503);
 return state;
}
const num=(request:NextRequest,name:string)=>{const v=request.nextUrl.searchParams.get(name);return v===null||v===""?undefined:Number(v);};

export async function GET(request:NextRequest){
 const access=chatAccess(request);
 if(!access?.actor.admin||!hasPermission(access.session,"clientes.visualizar")||!hasPermission(access.session,"comercial.editar")||!hasPermission(access.session,"os.visualizar"))return reply({error:"Carteira restrita à administração."},403);
 try{
  const kind=request.nextUrl.searchParams.get("tipo")||"";
  if(kind&&!returnKinds.includes(kind as ReturnKind))return reply({error:"Tipo inválido."},400);
  const offset=num(request,"offset")??0;
  if(!Number.isSafeInteger(offset)||offset<0||offset>100_000)return reply({error:"Página inválida."},400);
  await assertActiveWhatsAppCompany(access.companyId);
  const state=await operationalState(request,access);
  const {rows,summary}=customerReturnPortfolio(state,{today:agendaToday(),inactiveDays:num(request,"inativo"),maintenanceDays:num(request,"manutencao"),quoteDays:num(request,"orcamento")});
  const priority=request.nextUrl.searchParams.get("prioridade")||"all",query=request.nextUrl.searchParams.get("q")||"";
  if(!returnPriorities.includes(priority as ReturnPriority)||query.length>120)return reply({error:"Filtro inválido."},400);
  const review=request.nextUrl.searchParams.get("revisar");
  if(review!==null){
   const ref=request.nextUrl.searchParams.get("referencia")||"";
   if(!kind||!review||review.length>96||!ref||ref.length>96)return reply({error:"Referência inválida."},400);
   const matches=rows.filter(row=>row.customerId===review&&row.refId===ref&&row.kind===kind);
   if(matches.length!==1||await isWhatsAppContactBlocked(access.companyId,matches[0].phone).catch(()=>true))return reply({error:"Oportunidade alterada ou contato não liberado. Atualize a carteira."},409);
   return reply({companyId:access.companyId,row:matches[0],checkedAt:new Date().toISOString()});
  }
  const filtered=filterReturnPortfolio(rows,kind as ReturnKind|"",query,priority as ReturnPriority);
  const page=filtered.slice(offset,offset+PAGE);
  // Quem pediu para não receber mensagens em qualquer número da empresa não aparece para contato.
  const blocked=await Promise.all(page.map(row=>isWhatsAppContactBlocked(access.companyId,row.phone).catch(()=>true)));
  const items=page.filter((_,index)=>!blocked[index]);
  return reply({
   companyId:access.companyId,checkedAt:new Date().toISOString(),summary,
   items,hiddenOptOut:page.length-items.length,total:filtered.length,offset,
   nextOffset:offset+PAGE<filtered.length?offset+PAGE:null,
  });
 }catch(error){
  return error instanceof PortfolioError?reply({error:error.message},error.status):reply({error:"Não foi possível montar a carteira agora."},503);
 }
}
