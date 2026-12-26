import {NextRequest,NextResponse} from "next/server";
import {chatAccess,readChat} from "@/lib/chatdesk-store";
import {canReadChat} from "@/lib/chatdesk-local";
import {hasPermission} from "@/lib/permissions";
import {GET as getState} from "../../state/route";
import {verifiedContextEvent} from "@/lib/proar-attendance-system-context";
import {contextualCatalog,commercialSeed} from "@/lib/proar-attendance-commercial";
import {BUDGET_PRICE_TABLES,type BudgetPriceTable} from "@/lib/pdv-price-tables";
import type {ActionState} from "@/lib/chatdesk-actions";
import type {AdditionalWhatsAppChannel} from "@/lib/whatsapp-channel-identity";
const reply=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 const access=chatAccess(request);if(!access)return reply({error:"Acesso ao atendimento não autorizado."},403);
 const q=request.nextUrl.searchParams,company=q.get("companyId"),channel=q.get("channel"),phone=q.get("phone"),account=q.get("accountNumber"),eventId=q.get("eventId");
 if(company!==access.companyId)return reply({error:"Acesso negado para outra empresa."},403);
 const role=access.session.role.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
 if(/^(tecnico|prestador)/.test(role)||!hasPermission(access.session,"comercial.editar"))return reply({error:"Seu perfil não permite consultar preços comerciais."},403);
 const table=(q.get("table")||"Padrão") as BudgetPriceTable,query=q.get("query")??undefined,quantity=Number(q.get("quantity")||"1");
 if(!channel||!["principal","2","3","4"].includes(channel)||!phone||!account||![phone,account].every(s=>/^[1-9]\d{9,14}$/.test(s))||!eventId||eventId.length>150||q.has("include")||!BUDGET_PRICE_TABLES.includes(table)||query!==undefined&&query.length>100||!Number.isFinite(quantity)||quantity<=0||quantity>10000)return reply({error:"Consulta inválida."},422);
 try{
  const chat=await readChat(company!,phone,channel==="principal"?undefined:channel as AdditionalWhatsAppChannel);
  if(!chat||chat.phone!==phone||!canReadChat(access.actor,chat))return reply({error:"Atendimento indisponível."},404);
  if(!verifiedContextEvent(chat,company!,channel,account,eventId))return reply({error:"A conversa mudou. Atualize antes de consultar."},409);
  const message=chat.messages.find(m=>m.id===eventId&&m.direction==="in");
  const seed=commercialSeed(message?.text||"");
  if(!seed.relevant)return reply({rows:[],notice:"A mensagem não contém uma consulta comercial clara."});
  const term=query??seed.query;
  if(!term)return reply({rows:[],notice:"Identifique o produto ou serviço e pesquise no catálogo."});
  const response=await getState(request),data=await response.json();
  if(!response.ok||!data.state||data.canonicalCompanyId!==company||data.state._companyId&&data.state._companyId!==company)return reply({error:"Base comercial não confirmada."},503);
  const state=data.state as ActionState,entitled=access.session.entitledModules;
  const allowed=["Produtos","Serviços"].filter(name=>(!Array.isArray(entitled)||entitled.includes(name))&&Object.hasOwn(state.moduleRecords,name));
  if(!allowed.length)return reply({error:"Nenhum catálogo disponível ao seu perfil."},403);
  return reply({rows:contextualCatalog(state,term,quantity,table,allowed,hasPermission(access.session,"estoque.visualizar")),checkedAt:new Date().toISOString(),table,notice:"Preços vigentes no cadastro para revisão; nenhuma disponibilidade ou venda confirmada."});
 }catch{return reply({error:"Consulta comercial indisponível. Confira quantidade e tente novamente."},503);}
}
