import {assertCompletionReview,completionReview,completionEvidenceHash,requestCompletionReview,decideCompletionReview} from "../../../../lib/mobile-completion-review";
import {canSeeAllMobileOrders,isOpenMobileOrder} from "../../../../lib/mobile-field";
import {fieldEquipmentPassport,technicalEquipmentForOrder} from "../../../../lib/mobile-equipment-passport";
import {readTechnicalEquipmentScan} from "../../../../lib/mobile-equipment-scan";
import {requiredSecret} from "../../../../lib/security-env";
import {companyReportLogoFilter} from "@/lib/company-report-logo";
import { fieldCatalogReceipt,fieldServiceCatalog } from "../../../../lib/mobile-service-catalog";
import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { hasPermission, sessionFromRequest, type Permission } from "../../../../lib/permissions";
import { routeContext } from "../../../../lib/work-route-store";
import { activeJourneyContext } from "../../../../lib/journey-gate";
import { technicianRole, applyFieldOrder, fieldOrderFingerprint, type FieldOrderCommand } from "../../../../lib/mobile-workday";
import { FieldSupportError } from "../../../../lib/field-support";
import { RouteError, validatePoint } from "../../../../lib/work-routes";
import { prepareOperationalState, independentOperationalRows, OperationError, type ErpState } from "../../../../lib/operational-ledger";
import { commitNeonOperationalState, PRIMARY_DATABASE_URL, databaseFetch, supabaseRest } from "../../../../lib/supabase-rest";
import { tenantHeaders } from "../../../../lib/tenant-rest";
import { improveFieldOrder, mobileMutationActions, type ImprovementCommand } from "../../../../lib/mobile-order-improvements";
import { externalizeOrderMedia } from "../../../../lib/order-media-store";
import { blobMediaPut, orderMediaStorageReady } from "../../../../lib/order-media-blob";
import { assignedToSession } from "../../../../lib/mobile-field";

import { fieldCustomerHistory, fieldOrderReceipt } from "../../../../lib/mobile-order-records";

export const runtime="nodejs";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:NextRequest) {
  const session=sessionFromRequest(request);if(!session)return reply({error:"Sessão inválida."},401);
  if(!hasPermission(session,"os.editar"))return reply({error:"Seu perfil não pode editar OS."},403);
  if(request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Origem não autorizada."},403);
  try{
    const raw=await request.text();if(raw.length>1200000)return reply({error:"Reduza o tamanho das imagens antes de enviar."},413);
    let command:FieldOrderCommand|ImprovementCommand|{action:"require-completion-review"|"decide-completion-review";orderId:string;requestId:string;expectedVersion:number;expectedToken?:string;approved?:unknown;reason?:unknown};try{command=JSON.parse(raw);}catch{throw new FieldSupportError("JSON inválido.",400);}
    if(!/^[A-Za-z0-9_-]{8,100}$/.test(command.requestId||"")||!Number.isInteger(command.expectedVersion)||command.expectedVersion<0)throw new FieldSupportError("Operação inválida.");
    if(!/^[a-f0-9]{64}$/.test(command.expectedToken||""))throw new FieldSupportError("Atualize os dados da OS antes de salvar.",409);
    const fingerprint=createHash("sha256").update(JSON.stringify({command,username:session.username})).digest("hex");
    for(let attempt=0;attempt<3;attempt++){
      const c=await routeContext(session);
      const state=c.state as ErpState;
      const replay=state._mobileFieldOps?.[command.requestId];
      if(replay){
        if(replay!==fingerprint)throw new FieldSupportError("Identificador já usado em outra operação.",409);
        const confirmed=(state.serviceOrders||[]).find(item=>item.id===command.orderId);
        if(!confirmed||!assignedToSession(confirmed,{...session,employeeId:c.actor?.employeeId}))throw new FieldSupportError("OS não disponível para este perfil.",403);
        return reply({saved:true,replay:true,orderId:command.orderId,version:confirmed.fieldVersion,item:fieldCatalogReceipt(confirmed,command.action,"serviceId" in command?command.serviceId:undefined),status:confirmed.status,reviewStatus:command.action==="request-review"?"pending":completionReview(confirmed)?.status,equipmentIds:confirmed.equipmentIds||[],completedAt:confirmed.checkOutAt||null});
      }
      if(technicianRole(session.role))await activeJourneyContext(session);
      if(Object.keys(state._mobileFieldOps||{}).length>=10000)throw new FieldSupportError("Limite de auditoria mobile atingido. Solicite arquivamento.",409);
      const order=(state.serviceOrders||[]).find(item=>item.id===command.orderId);if(!order)throw new FieldSupportError("Esta OS não está disponível para edição no Mobile. Abra a ordem no ProAR principal ou fale com o responsável.",404);
      const actor={...session,employeeId:c.actor?.employeeId};
      if(!assignedToSession(order,actor))throw new FieldSupportError("OS não disponível para este perfil.",403);
      const currentVersion=Number(order.fieldVersion||0);
      if(currentVersion!==command.expectedVersion||command.expectedToken!==fieldOrderFingerprint(order)){
        return reply({error:"Esta O.S. foi alterada no servidor. A operação local não foi aplicada.",code:"OS_VERSION_CONFLICT",conflict:{expectedVersion:command.expectedVersion,currentVersion}},409);
      }
      if(technicianRole(session.role) && ["start","finish"].includes(command.action)){
        if(!("point" in command) || !command.point)throw new FieldSupportError("Localização necessária para check-in/check-out.",403);
        const point=validatePoint(command.point,new Date().toISOString());
        if(!point.reliable || Math.abs(Date.now()-Date.parse(point.capturedAt))>120000)throw new FieldSupportError("Atualize o sinal GPS com precisão de até 100 m.");
      }
      const improvement=mobileMutationActions.includes(command.action)?improveFieldOrder(order,state.moduleRecords?.Equipamentos || [],command as ImprovementCommand,{...session,employeeId:c.actor?.employeeId},hasPermission(session,"aprovacoes.aprovar"),new Date().toISOString(),state.moduleRecords?.Serviços||[],state.moduleRecords?.Produtos||[]):null;
      const managingReview=command.action==="require-completion-review"||command.action==="decide-completion-review";
      let reviewOrder:typeof order|undefined;
      if(managingReview){
        if(!canSeeAllMobileOrders(actor)||!hasPermission(session,"aprovacoes.aprovar"))throw new FieldSupportError("Ação restrita ao supervisor autorizado.",403);
        if(!isOpenMobileOrder(order.status))throw new FieldSupportError("A OS já foi concluída ou cancelada.",409);
        const now=new Date().toISOString();
        if(command.action==="require-completion-review"){
          if(order.fieldCompletionReviewRequired===true||order.fieldCompletionReview!=null)throw new FieldSupportError("A revisão já é obrigatória.",409);
          reviewOrder={...order,fieldCompletionReviewRequired:true,fieldVersion:currentVersion+1,updatedAt:now};
        }else if(command.action==="decide-completion-review"){
          if(!("approved" in command)||typeof command.approved!=="boolean")throw new FieldSupportError("Informe a decisão.");
          reviewOrder={...order,fieldCompletionReview:decideCompletionReview(order,session.username,command.approved,command.reason,now),fieldVersion:currentVersion+1,updatedAt:now};
        }
      }
      if(command.action==="request-review"){
        if(order.fieldCompletionReviewRequired!==true)throw new FieldSupportError("Esta OS não está configurada para revisão supervisionada.",409);
        const review=completionReview(order);
        if(review?.status==="pending")throw new FieldSupportError("Já existe uma revisão pendente. Aguarde a decisão do supervisor.",409);
      }
      const nextOrder=reviewOrder||improvement?.order || applyFieldOrder(order,command as FieldOrderCommand,{...session,employeeId:c.actor?.employeeId},new Date().toISOString(),state.moduleRecords?.Equipamentos || []);
      const incoming={...state,serviceOrders:state.serviceOrders!.map(item=>item.id===command.orderId?nextOrder:item),...(improvement?{moduleRecords:{...state.moduleRecords,Equipamentos:improvement.equipment}}:{})};
      // Only the server-built, customer/location-scoped equipment record gets this permission.
      const validated=prepareOperationalState(state,incoming,{username:session.username,displayName:session.displayName,can:permission=>hasPermission(session,permission as Permission)||(command.action==="register-equipment"&&permission==="equipamentos.editar")},undefined,undefined,command.action==="apply-sla-policy"?command.orderId:undefined,managingReview||command.action==="request-review"||command.action==="finish"?{id:command.orderId,finish:command.action==="finish"}:undefined);
      if(command.action==="finish"&&(order.fieldCompletionReviewRequired===true||order.fieldCompletionReview!=null))assertCompletionReview(order,validated.serviceOrders!.find(item=>item.id===command.orderId)!);
      const withMedia=orderMediaStorageReady()?(await externalizeOrderMedia(validated,c.company,blobMediaPut)).state:validated;
      const persistedOrder=withMedia.serviceOrders!.find(item=>item.id===command.orderId)!;
      if(command.action==="request-review"){
        const existing=completionReview(order);
        if(existing?.status==="accepted"&&existing.evidenceHash===completionEvidenceHash(persistedOrder))throw new FieldSupportError("Estas evidências já foram aprovadas. Confirme a conclusão.",409);
        persistedOrder.fieldCompletionReview=requestCompletionReview(persistedOrder,session.username,new Date().toISOString());
      }
      if(command.action==="finish"&&(order.fieldCompletionReviewRequired===true||order.fieldCompletionReview!=null))assertCompletionReview(order,persistedOrder);
      const revision=Number(state._revision||0),payload={...withMedia,_mobileFieldOps:{...(state._mobileFieldOps||{}),[command.requestId]:fingerprint},_revision:revision+1,_updatedAt:new Date().toISOString(),_companyId:c.company};
      const id=c.db.dedicated?"main":c.company;
      const result={saved:true,version:nextOrder.fieldVersion,item:fieldCatalogReceipt(payload.serviceOrders!.find(item=>item.id===command.orderId)!,command.action,"serviceId" in command?command.serviceId:undefined),orderId:command.orderId,status:nextOrder.status,reviewStatus:completionReview(persistedOrder)?.status,equipmentIds:nextOrder.equipmentIds||[],completedAt:nextOrder.checkOutAt||null};
      if(c.db.url===PRIMARY_DATABASE_URL){if(await commitNeonOperationalState(id,revision,payload,independentOperationalRows(c.company,payload,state)))return reply(result);}
      else{const filter=state._revision===undefined?"payload->>_revision=is.null":`payload->>_revision=eq.${revision}`;
        const response=await databaseFetch(`${c.db.url}/rest/v1/proar_state?id=eq.${encodeURIComponent(id)}&${filter}&select=payload`,{method:"PATCH",headers:{...tenantHeaders(c.db.key),Prefer:"return=representation"},body:JSON.stringify({payload,updated_at:payload._updatedAt})});
        if(!response.ok)throw new FieldSupportError("Falha ao confirmar a OS.",503);if((await response.json()).length)return reply(result);}
    }
    return reply({error:"Outro usuário alterou a OS. Atualize e tente novamente."},409);
  }catch(error){return error instanceof FieldSupportError || error instanceof RouteError || error instanceof OperationError ? reply({error:error.message},error.status) : reply({error:"Não foi possível confirmar a OS no banco."},503);}
}

export async function GET(request:NextRequest){
  const session=sessionFromRequest(request);if(!session)return reply({error:"Sessão inválida."},401);
  if(!hasPermission(session,"os.visualizar"))return reply({error:"Acesso não autorizado."},403);
  try{
    const c=await routeContext(session),state=c.state as ErpState;
    const order=(state.serviceOrders||[]).find(item=>item.id===request.nextUrl.searchParams.get("orderId"));
    if(!order || !assignedToSession(order,{...session,employeeId:c.actor?.employeeId}))return reply({error:"OS não disponível para este perfil."},403);
    if(request.nextUrl.searchParams.get("view")==="service-catalog")return reply(fieldServiceCatalog(state.moduleRecords?.Serviços||[],request.nextUrl.searchParams.get("q")||"",Number(request.nextUrl.searchParams.get("offset")||0)));
    if(request.nextUrl.searchParams.get("view")==="product-catalog")return reply(fieldServiceCatalog(state.moduleRecords?.Produtos||[],request.nextUrl.searchParams.get("q")||"",Number(request.nextUrl.searchParams.get("offset")||0)));
    if(request.nextUrl.searchParams.get("view")==="customer-history")return reply({history:fieldCustomerHistory(order,state.serviceOrders||[])});
    if(request.nextUrl.searchParams.get("view")==="receipt"){
      let company;
      try {
        for(const id of [...new Set([c.company,session.companyId].filter(Boolean))]){
          const filter=companyReportLogoFilter(id!,{primaryId:process.env.PROAR_PRIMARY_COMPANY_ID,primarySlug:process.env.PROAR_PRIMARY_COMPANY_SLUG});if(!filter)continue;
          const response=await supabaseRest(`proar_companies?select=trade_name,legal_name,cnpj,cpf,phone,whatsapp,email,address,city,state,zip_code,state_registration,municipal_registration,logo_path,brand_config&${filter}&limit=1`);
          if(response.ok){const row=(await response.json())[0];if(row){company={name:String(row.trade_name||row.legal_name||""),legalName:String(row.legal_name||""),document:String(row.cnpj||row.cpf||""),phone:String(row.phone||""),whatsapp:String(row.whatsapp||""),email:String(row.email||""),address:String(row.address||""),city:String(row.city||""),state:String(row.state||""),zipCode:String(row.zip_code||""),stateRegistration:String(row.state_registration||""),municipalRegistration:String(row.municipal_registration||""),logo:String(row.logo_path??row.brand_config?.logo??"").slice(0,8_000_001)};break;}}
        }
      }catch{/* Company header is optional; never substitute another tenant's identity. */}
      const receipt=fieldOrderReceipt(order,company);return receipt?reply({receipt}):reply({error:"A OS ainda não possui conclusão confirmada."},409);
    }
    const rawLabel=request.nextUrl.searchParams.get("equipmentLabel");
    const label=rawLabel===null?null:readTechnicalEquipmentScan(rawLabel,request.nextUrl.origin);
    const equipmentId=request.nextUrl.searchParams.get("equipmentId")||"";
    if((rawLabel!==null&&!label)||(label&&equipmentId))return reply({error:"Etiqueta inválida ou ambígua."},400);
    let secret:string|undefined;
    if(label){try{secret=process.env.PROAR_EQUIPMENT_LABEL_SECRET||requiredSecret("PROAR_SESSION_SECRET");}catch{/* Manual list stays available. */}}
    const equipment=technicalEquipmentForOrder(order,state.moduleRecords?.Equipamentos||[],label?{label}:{id:equipmentId},c.company,secret);
    return reply(fieldEquipmentPassport(equipment,order,state.serviceOrders||[]));
  }catch(error){return error instanceof FieldSupportError?reply({error:error.message},error.status):reply({error:"Histórico indisponível."},503);}
}
