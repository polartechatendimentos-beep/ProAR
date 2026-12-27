import {NextRequest,NextResponse} from "next/server";
import {commercialPaymentQuotes} from "@/lib/proar-commercial-payment-policy";
import {chatAccess,readChat,chatSettings} from "@/lib/chatdesk-store";
import {canReadChat} from "@/lib/chatdesk-local";
import {hasPermission} from "@/lib/permissions";
import {loadAutonomousState} from "@/lib/proar-autonomous-store";
import {verifiedContextEvent} from "@/lib/proar-attendance-system-context";
import {prepareCommercialQuote,validateQuoteSelection} from "@/lib/proar-commercial-quote-preview";
import {BUDGET_PRICE_TABLES,type BudgetPriceTable} from "@/lib/pdv-price-tables";
import {additionalChannel} from "@/lib/whatsapp-channel-identity";
import {evolutionConnection,assertActiveWhatsAppCompany} from "@/lib/evolution-tenant";
import {extraEvolutionConfig} from "@/lib/evolution-extra-channel";
import {verifiedWhatsAppOrigin} from "@/lib/whatsapp-account-origin";
export const runtime="nodejs";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
/** Staff-only calculation. This POST stores nothing, sends no WhatsApp, creates
 * no budget/OS and reserves no material. All prices come from the fresh ERP. */
export async function POST(request:NextRequest){
 const a=chatAccess(request);
 if(!a||request.headers.get("X-Proar-Company-ID")!==a.companyId||!hasPermission(a.session,"comercial.editar")||/^(tecnico|prestador)/.test(a.session.role.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase()))return reply({error:"Sem permissão para calcular cotação."},403);
 let body:Record<string,unknown>;
 try{
  const raw=await request.text();if(raw.length>12000)return reply({error:"Cotação muito grande."},413);
  const parsed=JSON.parse(raw);if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))return reply({error:"Cotação inválida."},422);body=parsed;
 }catch{return reply({error:"Cotação inválida."},422);}
 const {companyId,phone,channel:channelName,accountNumber,eventId,table}=body;
 if(companyId!==a.companyId||typeof phone!=="string"||! /^[1-9]\d{9,14}$/.test(phone)||typeof accountNumber!=="string"||! /^[1-9]\d{9,14}$/.test(accountNumber)||typeof channelName!=="string"||!["principal","2","3","4"].includes(channelName)||typeof eventId!=="string"||!eventId||eventId.length>150||!BUDGET_PRICE_TABLES.includes(table as BudgetPriceTable))return reply({error:"Conversa ou tabela inválida."},422);
 let items;try{items=validateQuoteSelection(body.items);}catch(error){return reply({error:error instanceof Error?error.message:"Itens inválidos."},422);}
 const channel=channelName==="principal"?undefined:additionalChannel(channelName);
 try{
  await assertActiveWhatsAppCompany(a.companyId);
  const chat=await readChat(a.companyId,phone,channel);
  if(!chat||!canReadChat(a.actor,chat))return reply({error:"Atendimento indisponível."},404);
  const config=channel?extraEvolutionConfig(a.companyId,channel):(await evolutionConnection(a.companyId))?.config;
  if(!config)return reply({error:"Conexão indisponível."},409);
  const origin=await verifiedWhatsAppOrigin(config,channel??"principal");
  if(origin.accountNumber!==accountNumber||!verifiedContextEvent(chat,a.companyId,channelName,accountNumber,eventId)||chat.messages.find(m=>m.id===eventId)?.origin?.instance!==origin.instance)return reply({error:"A conversa mudou. Atualize antes de consultar."},409);
  const [{state},settings]=await Promise.all([loadAutonomousState(a.companyId),chatSettings(a.companyId)]);
  if(settings.companyId!==a.companyId)return reply({error:"Configuração da empresa indisponível."},409);
  const entitled=a.session.entitledModules;
  const allowed=["Produtos","Serviços"].filter(name=>(!Array.isArray(entitled)||entitled.includes(name))&&Object.hasOwn(state.moduleRecords,name));
  const after=await readChat(a.companyId,phone,channel);
  const live=await verifiedWhatsAppOrigin(config,channel??"principal");
  if(!after||!canReadChat(a.actor,after)||live.accountNumber!==accountNumber||live.instance!==origin.instance||!verifiedContextEvent(after,a.companyId,channelName,accountNumber,eventId))return reply({error:"A conversa mudou durante a consulta."},409);
  try{
   const quote=prepareCommercialQuote(state,items,table as BudgetPriceTable,allowed,hasPermission(a.session,"estoque.visualizar"));
   const freshSettings=await chatSettings(a.companyId);
   if(freshSettings.companyId!==a.companyId||freshSettings.revision!==settings.revision)return reply({error:"As condições comerciais mudaram. Confira a cotação novamente."},409);
   const paymentOptions=quote.reviewRequired?[]:commercialPaymentQuotes(quote.totalCents,quote.table,freshSettings.profile?.commercialPaymentPolicies);
   return reply({quote,paymentOptions,checkedAt:new Date().toISOString(),eventId,accountNumber});
  }catch(error){return reply({error:error instanceof Error?error.message:"Cotação precisa de revisão."},422);}
 }catch{return reply({error:"Não foi possível conferir a cotação na base da empresa."},503);}
}
