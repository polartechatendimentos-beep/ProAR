import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import {runInNewContext} from 'node:vm';
import {createHash} from 'node:crypto';
import {applyFieldOrder,technicianRole,fieldOrderFingerprint} from '../lib/mobile-workday.ts';
import {improveFieldOrder,mobileMutationActions,fieldEquipmentHistory} from '../lib/mobile-order-improvements.ts';
import {fieldCatalogReceipt,fieldServiceCatalog} from "../lib/mobile-service-catalog.ts";
import {fieldCustomerHistory,fieldOrderReceipt} from '../lib/mobile-order-records.ts';
import {assignedToSession} from '../lib/mobile-field.ts';
import {companyReportLogoFilter} from '../lib/company-report-logo.ts';
import {FieldSupportError} from '../lib/field-support.ts';
import {RouteError,validatePoint} from '../lib/work-routes.ts';
import {OperationError,prepareOperationalState,independentOperationalRows} from '../lib/operational-ledger.ts';
import {assertCompletionReview,requestCompletionReview,completionEvidenceHash,completionReview} from '../lib/mobile-completion-review.ts';
import {queueOrderSubmission,orderSubmissionConfirmed} from '../lib/mobile-order-submission.ts';
const source=stripTypeScriptTypes(await readFile(new URL('../app/api/mobile/orders/route.ts',import.meta.url),'utf8')).replace(/^import .*;$/gm,'').replace(/^export /gm,'');
const order={id:'OS-1',tech:'tecnico',client:'Cliente',status:'Aberta',fieldVersion:0};
const state=()=>({customers:[],serviceOrders:[structuredClone(order)],moduleRecords:{},_revision:1});
function setup({canApprove=true,session={username:'tecnico',role:'Técnico'},journey=true,initialState}={}){
  let saved,journeyActive=journey;const context={company:'empresa',state:initialState || state(),db:{url:'neon://test',key:'test-only'},actor:{employeeId:'FUN-1'}};
  const handlers=runInNewContext(source+'\n({post:POST,get:GET});',{
    NextResponse:{json:(body,{status=200}={})=>({body,status})},createHash,sessionFromRequest:()=>session,hasPermission:(_session,permission)=>permission!=="aprovacoes.aprovar"||canApprove,
    routeContext:async()=>context,activeJourneyContext:async()=>{if(!journeyActive)throw new FieldSupportError('Jornada inativa',403);return context;},
    technicianRole,applyFieldOrder,fieldOrderFingerprint,improveFieldOrder,mobileMutationActions,fieldEquipmentHistory,fieldCustomerHistory,fieldOrderReceipt,assignedToSession,FieldSupportError,RouteError,validatePoint,prepareOperationalState,OperationError,independentOperationalRows,
    fieldCatalogReceipt,fieldServiceCatalog,companyReportLogoFilter,assertCompletionReview,requestCompletionReview,completionEvidenceHash,completionReview,process:{env:{}},
    supabaseRest:async()=>({ok:true,json:async()=>[{trade_name:"Empresa de teste",cnpj:"documento de teste"}]}),
    PRIMARY_DATABASE_URL:'neon://test',commitNeonOperationalState:async(_id,_revision,payload)=>{saved=payload;context.state=payload;return payload;},
  });
  return {fn:handlers.post,get:handlers.get,setJourney(value){journeyActive=value;},get saved(){return saved;}};
}
function request(body={},origin='https://app.test'){return{headers:new Headers({origin}),nextUrl:{origin:'https://app.test'},text:async()=>JSON.stringify(body)}}
const command=()=>({requestId:'save-order-12345',action:'save',orderId:'OS-1',expectedVersion:0,expectedToken:fieldOrderFingerprint(order),report:'Serviço registrado'});
test('API rejects missing session, cross-origin writes and inactive workdays',async()=>{
  assert.equal((await setup({session:null}).fn(request(command()))).status,401);
  assert.equal((await setup().fn(request(command(),'https://other.test'))).status,403);
  assert.equal((await setup({journey:false}).fn(request(command()))).status,403);
});
test('API commits report without accepting financial fields or exposing the ERP snapshot',async()=>{
  const api=setup(),result=await api.fn(request({...command(),data:{total:9999},total:9999,companyId:'another-tenant'}));
  assert.equal(result.status,200);assert.equal(result.body.saved,true);assert.equal(result.body.state,undefined);
  assert.equal(api.saved.serviceOrders[0].executedService,'Serviço registrado');assert.equal(api.saved.serviceOrders[0].total,undefined);assert.equal(api.saved._companyId,'empresa');
});
test('API retry does not duplicate effects, and stale fingerprints fail',async()=>{
  const api=setup();await api.fn(request(command()));const revision=api.saved._revision;
  const replay=await api.fn(request(command()));assert.equal(replay.body.replay,true);assert.equal(api.saved._revision,revision);
  const fresh=setup();assert.equal((await fresh.fn(request({...command(),expectedToken:'a'.repeat(64)}))).status,409);
});

test('mobile links eligible equipment and completes the OS atomically',async()=>{
  const image='data:image/png;base64,AAAA';
  const initial=state();
  initial.serviceOrders[0]={...order,customerId:'CLI-1',unitId:'UNIT-1',checkInAt:new Date().toISOString()};
  initial.moduleRecords.Equipamentos=[{id:'EQ-1',customerId:'CLI-1',unitId:'UNIT-1',name:'Ar condicionado'}];
  initial.moduleRecords.Funcionários=[{id:'FUN-1',name:'tecnico',status:'Ativo',employeeSignature:image}];
  const current=initial.serviceOrders[0];
  const api=setup({initialState:initial});
  const finish={...command(),action:'finish',expectedToken:fieldOrderFingerprint(current),equipmentIds:['EQ-1'],equipmentLabelPhotos:[image],diagnosis:'Vazamento localizado',report:'Carga de fluido efetuada',beforePhoto:image,afterPhoto:image,signature:image,signerName:'Responsável',checklist:{checkin:true,equipment:true,beforePhoto:true,afterPhoto:true,signature:true,executedService:true},point:{id:'gps-finish-12345',capturedAt:new Date().toISOString(),latitude:-20.8,longitude:-49.5,accuracy:10}};
  const result=await api.fn(request(finish));
  assert.equal(result.status,200,JSON.stringify(result.body));
  assert.equal(api.saved.serviceOrders[0].status,'Concluída');
  assert.deepEqual(api.saved.serviceOrders[0].equipmentIds,['EQ-1']);
  assert.ok(api.saved.serviceOrders[0].checkOutAt);
  assert.equal(api.saved.serviceOrders[0].receiptSignatures.client.image,image);
  assert.equal(api.saved.serviceOrders[0].receiptSignatures.technician.image,image);
  assert.equal(api.saved.serviceOrders[0].receiptSignatures.technician.source,'employee-default');
  const revision=api.saved._revision;
  api.setJourney(false);
  const replay=await api.fn(request(finish));
  assert.equal(replay.body.replay,true);
  assert.equal(replay.body.orderId,'OS-1');
  assert.equal(replay.body.status,'Concluída');
  assert.equal(replay.body.completedAt,api.saved.serviceOrders[0].checkOutAt);
  assert.equal(api.saved._revision,revision);
});
test('mobile completes without equipment or managerial exception even with equipment available',async()=>{
  const image='data:image/png;base64,AAAA';
  const initial=state();
  initial.serviceOrders[0]={...order,customerId:'CLI-1',unitId:'UNIT-1',checkInAt:new Date().toISOString()};
  initial.moduleRecords.Equipamentos=[{id:'EQ-1',customerId:'CLI-1',unitId:'UNIT-1',name:'Ar condicionado'}];
  initial.moduleRecords.Funcionários=[{id:'FUN-1',name:'tecnico',status:'Ativo',employeeSignature:image}];
  const current=initial.serviceOrders[0];
  const api=setup({initialState:initial});
  const finish={...command(),action:'finish',expectedToken:fieldOrderFingerprint(current),equipmentIds:[],equipmentLabelAbsent:true,equipmentLabelAbsentReason:'Equipamento sem etiqueta',diagnosis:'Vazamento localizado',report:'Carga de fluido efetuada',beforePhoto:image,afterPhoto:image,signature:image,signerName:'Responsável',checklist:{checkin:true,equipment:false,beforePhoto:true,afterPhoto:true,signature:true,executedService:true},point:{id:'gps-finish-12345',capturedAt:new Date().toISOString(),latitude:-20.8,longitude:-49.5,accuracy:10}};
  const result=await api.fn(request(finish));
  assert.equal(result.status,200,JSON.stringify(result.body));
  assert.equal(api.saved.serviceOrders[0].status,'Concluída');
  assert.deepEqual(api.saved.serviceOrders[0].equipmentIds,[]);
  assert.ok(api.saved.serviceOrders[0].checkOutAt);
  assert.equal(api.saved.serviceOrders[0].receiptSignatures.client.image,image);
  assert.equal(api.saved.serviceOrders[0].receiptSignatures.technician.image,image);
  assert.equal(api.saved.serviceOrders[0].receiptSignatures.technician.source,'employee-default');
  const revision=api.saved._revision;
  api.setJourney(false);
  const replay=await api.fn(request(finish));
  assert.equal(replay.body.replay,true);
  assert.equal(replay.body.orderId,'OS-1');
  assert.equal(replay.body.status,'Concluída');
  assert.equal(replay.body.completedAt,api.saved.serviceOrders[0].checkOutAt);
  assert.equal(api.saved._revision,revision);
});
test('mobile rejects equipment belonging to another customer',async()=>{
  const initial=state();
  initial.serviceOrders[0].customerId='CLI-1';
  initial.moduleRecords.Equipamentos=[{id:'EQ-OTHER',customerId:'CLI-OTHER'}];
  const api=setup({initialState:initial});
  const result=await api.fn(request({...command(),expectedToken:fieldOrderFingerprint(initial.serviceOrders[0]),equipmentIds:['EQ-OTHER']}));
  assert.equal(result.status,403);
  assert.equal(api.saved,undefined);
});

test('GET history and receipt authorize the requested order before projecting client data',async()=>{
  const initial=state();initial.serviceOrders[0].customerId='CLI-1';
  const completed={id:'OS-HISTORY',customerId:'CLI-1',tech:'tecnico',status:'Concluída',checkOutAt:'2026-10-15T15:00:00Z',executedService:'Serviço',privateNote:'secret'};
  initial.serviceOrders.push(completed,{...completed,id:'OS-FOREIGN',customerId:'CLI-2',tech:'outro'});
  const api=setup({initialState:initial});
  const get=(orderId,view)=>api.get({nextUrl:{searchParams:new URLSearchParams({orderId,view})}});
  const history=await get('OS-1','customer-history');assert.equal(history.status,200);assert.equal(history.body.history.length,1);assert.ok(!JSON.stringify(history.body).includes('secret'));
  assert.equal((await get('OS-FOREIGN','receipt')).status,403);
  assert.equal((await get('OS-1','receipt')).status,409);
  const receipt=await get('OS-HISTORY','receipt');assert.equal(receipt.status,200);assert.equal(receipt.body.receipt.report,'Serviço');assert.equal(receipt.body.receipt.company.name,'Empresa de teste');assert.equal(receipt.body.receipt.privateNote,undefined);
});

test("mobile API adds catalog service and product and returns only the confirmation, even after retry",async()=>{
 const initial=state();initial.serviceOrders[0].total=650;
 initial.moduleRecords.Serviços=[{id:"S1",name:"Higienização teste",price:200}];
 initial.moduleRecords.Produtos=[{id:"P1",name:"Suporte teste",price:50,stockCurrent:4}];
 const api=setup({initialState:initial});
 for(const [index,action,serviceId,kind] of [[0,"add-service","S1","Serviço"],[1,"add-product","P1","Produto"]]){
   const cmd={...command(),expectedToken:fieldOrderFingerprint((api.saved||initial).serviceOrders[0]),action,serviceId,quantity:1.5,expectedVersion:index,requestId:"catalog-operation-"+index};
   const response=await api.fn(request(cmd));
   assert.equal(response.status,200,JSON.stringify(response.body));
   assert.equal(response.body.item.kind,kind);
   assert.equal(response.body.item.id,serviceId);
   assert.equal(response.body.item.quantity,1.5);
   assert.equal(response.body.item.price,undefined);
   assert.equal(api.saved.serviceOrders[0].total,650);
   assert.equal(api.saved.moduleRecords.Produtos[0].stockCurrent,4);
   const replay=await api.fn(request(cmd));
   assert.equal(replay.body.replay,true);
   assert.equal(replay.body.item.id,serviceId);
   assert.equal(api.saved.serviceOrders[0].catalogItems.length,index+1);
 }
});

test('checklist retomado após ficar offline exige aprovação independente e não duplica a revisão',async()=>{
 const initial=state(),image='data:image/png;base64,AAAA';
 initial.serviceOrders[0]={...order,employeeId:'FUN-1',checkInAt:new Date().toISOString()};
 const base=initial.serviceOrders[0];
 const api=setup({initialState:initial});
 const original={...command(),requestId:'offline-review-123',action:'request-review',expectedToken:fieldOrderFingerprint(base),
  diagnosis:'Condição inicial de teste',report:'Serviço de teste',beforePhotos:[image],afterPhotos:[image],equipmentLabelPhotos:[image],signature:image,signerName:'Cliente teste',
  checklist:{checkin:true,equipmentLabel:true,equipment:false,beforePhoto:true,afterPhoto:true,signature:true,executedService:true,diagnosis:true}};
 const local=JSON.parse(JSON.stringify(queueOrderSubmission(original)));
 assert.equal(api.saved,undefined);
 assert.equal(orderSubmissionConfirmed(local,{saved:true,orderId:base.id}),false);
 const received=await api.fn(request(local.command));
 assert.equal(received.status,200,JSON.stringify(received.body));
 assert.equal(received.body.reviewStatus,'pending');
 assert.equal(received.body.completedAt,null);
 assert.ok(orderSubmissionConfirmed(local,received.body));
 const saved=api.saved;
 const replay=await api.fn(request(local.command));
 assert.equal(replay.body.replay,true);
 assert.equal(api.saved._revision,saved._revision);
 assert.equal(api.saved.serviceOrders[0].photos.before.length,1);

 const active=saved.serviceOrders[0];
 function decision(current,reason='Checklist e evidências conferidos'){
  return {...command(),requestId:'decision-'+current.fieldVersion,action:'decide-completion-review',expectedVersion:current.fieldVersion,
   expectedToken:fieldOrderFingerprint(current),decision:'Aprovado',reason};
 }
 const point={id:'check-out-test-123',capturedAt:new Date().toISOString(),latitude:-20.8,longitude:-49.5,accuracy:10};
 function finish(current){
  return {...command(),requestId:'finish-review-123',action:'finish',expectedVersion:current.fieldVersion,
   expectedToken:fieldOrderFingerprint(current),report:undefined,checklist:original.checklist,point};
 }
 assert.equal((await api.fn(request(finish(active)))).status,409);
 const author=setup({initialState:saved,session:{username:'tecnico',role:'Administrador'}});
 assert.equal((await author.fn(request(decision(active)))).status,403);
 const unauthorized=setup({initialState:saved,session:{username:'supervisor',role:'Administrador'},canApprove:false});
 assert.equal((await unauthorized.fn(request(decision(active)))).status,403);
 const reviewer=setup({initialState:saved,session:{username:'supervisor',role:'Administrador'}});
 const changed={...active,executedService:'Evidências alteradas'};
 const stale=setup({initialState:{...saved,serviceOrders:[changed]},session:{username:'supervisor',role:'Administrador'}});
 assert.equal((await stale.fn(request(decision(changed)))).status,409);
 const accepted=await reviewer.fn(request(decision(active)));
 assert.equal(accepted.status,200,JSON.stringify(accepted.body));
 assert.equal(accepted.body.reviewStatus,'accepted');
 assert.equal(accepted.body.completedAt,null);
 const approved=reviewer.saved.serviceOrders[0];
 const after=setup({initialState:reviewer.saved});
 const completed=await after.fn(request(finish(approved)));
 assert.equal(completed.status,200,JSON.stringify(completed.body));
 assert.equal(completed.body.status,'Concluída');
 assert.ok(completed.body.completedAt);
});

test("SLA no Mobile aplica exceções com autorização, histórico e proteção de revisão",async()=>{
  const noManager=setup({canApprove:false,session:{username:"gestor",role:"Administrador"}});
  const api=setup({session:{username:"gestor",role:"Administrador"}});
  const sla={...command(),requestId:"sla-calendar-001",action:"apply-sla-policy",date:"2025-12-19",time:"16:00",
    reason:"Contrato de teste, feriado local e pausa autorizada",
    policy:{hours:4,calendar:"business",localHolidays:["2025-12-22"],pause:{startAt:"2025-12-19T20:00:00.000Z",endAt:"2025-12-22T12:00:00.000Z"}}};
  assert.equal((await noManager.fn(request(sla))).status,403);
  assert.equal(noManager.saved,undefined);
  const accepted=await api.fn(request(sla));
  assert.equal(accepted.status,200,JSON.stringify(accepted.body));
  assert.equal(api.saved.serviceOrders[0].fieldContractSla.dueAt,"2025-12-23T14:00:00.000Z");
  assert.equal(api.saved.serviceOrders[0].fieldVersion,1);
  assert.equal((await api.fn(request(sla))).body.replay,true);
  assert.equal((await api.fn(request({...sla,requestId:"sla-calendar-002"}))).status,409);
  assert.equal(api.saved.serviceOrders[0].fieldVersion,1);
});
