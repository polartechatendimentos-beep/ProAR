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
import {assertCompletionReview,completionReview,completionEvidenceHash,requestCompletionReview,decideCompletionReview} from '../lib/mobile-completion-review.ts';
import {assignedToSession,canSeeAllMobileOrders,isOpenMobileOrder} from '../lib/mobile-field.ts';
import {companyReportLogoFilter} from '../lib/company-report-logo.ts';
import {FieldSupportError} from '../lib/field-support.ts';
import {readTechnicalEquipmentScan} from "../lib/mobile-equipment-scan.ts";
import {fieldEquipmentPassport,technicalEquipmentForOrder} from "../lib/mobile-equipment-passport.ts";
import {createEquipmentLabel} from "../lib/equipment-maintenance-label.ts";
import {RouteError,validatePoint} from '../lib/work-routes.ts';
import {OperationError,prepareOperationalState,independentOperationalRows} from '../lib/operational-ledger.ts';
const source=stripTypeScriptTypes(await readFile(new URL('../app/api/mobile/orders/route.ts',import.meta.url),'utf8')).replace(/^import .*;$/gm,'').replace(/^export /gm,'');
const order={id:'OS-1',tech:'tecnico',client:'Cliente',status:'Aberta',fieldVersion:0};
const state=()=>({customers:[],serviceOrders:[structuredClone(order)],moduleRecords:{},_revision:1});
function setup({session={username:'tecnico',role:'Técnico'},journey=true,initialState}={}){
  let saved,journeyActive=journey,currentSession=session;const context={company:'empresa',state:initialState || state(),db:{url:'neon://test',key:'test-only'},actor:{employeeId:'FUN-1'}};
  const handlers=runInNewContext(source+'\n({post:POST,get:GET});',{orderMediaStorageReady:()=>false,externalizeOrderMedia:async state=>({state,uploaded:0,kept:0}),blobMediaPut:async()=>{},
    NextResponse:{json:(body,{status=200}={})=>({body,status})},createHash,sessionFromRequest:()=>currentSession,hasPermission:()=>true,
    routeContext:async()=>context,activeJourneyContext:async()=>{if(!journeyActive)throw new FieldSupportError('Jornada inativa',403);return context;},
    technicianRole,applyFieldOrder,fieldOrderFingerprint,improveFieldOrder,mobileMutationActions,fieldEquipmentHistory,fieldCustomerHistory,fieldOrderReceipt,assignedToSession,FieldSupportError,RouteError,validatePoint,prepareOperationalState,OperationError,independentOperationalRows,
    fieldCatalogReceipt,fieldServiceCatalog,companyReportLogoFilter,assertCompletionReview,completionReview,completionEvidenceHash,requestCompletionReview,decideCompletionReview,canSeeAllMobileOrders,isOpenMobileOrder,readTechnicalEquipmentScan,fieldEquipmentPassport,technicalEquipmentForOrder,requiredSecret:()=>"test-label-secret",process:{env:{}},
    supabaseRest:async()=>({ok:true,json:async()=>[{trade_name:"Empresa de teste",cnpj:"documento de teste"}]}),
    PRIMARY_DATABASE_URL:'neon://test',commitNeonOperationalState:async(_id,_revision,payload)=>{saved=payload;context.state=payload;return payload;},
  });
  return {fn:handlers.post,get:handlers.get,setSession(value){currentSession=value;},setJourney(value){journeyActive=value;},get saved(){return saved;}};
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

test("prazo contratual: valida autoridade, grava com histórico e rejeita edição com token antigo",async()=>{
 const cmd={...command(),action:"apply-sla-policy",date:"2026-09-10",time:"08:00",
  policy:{hours:2,calendar:"business",localHolidays:["2026-09-10"],pause:{startAt:"2026-09-11T11:00:00.000Z",endAt:"2026-09-11T12:00:00.000Z"}},
  reason:"Cláusula 7 e pausa autorizada"};
 const technician=setup();
 assert.equal((await technician.fn(request(cmd))).status,403);
 assert.equal(technician.saved,undefined);
 const api=setup({session:{username:"gestor",role:"Administrador"}});
 const first=await api.fn(request(cmd));
 assert.equal(first.status,200,JSON.stringify(first.body));
 const saved=api.saved.serviceOrders[0];
 assert.equal(saved.fieldContractSla.dueAt,"2026-09-11T14:00:00.000Z");
 assert.equal(saved.fieldContractSla.recordedBy,"gestor");
 assert.equal(saved.fieldVersion,1);
 assert.equal((await api.fn(request(cmd))).body.replay,true);
 assert.equal((await api.fn(request({...cmd,requestId:"sla-exemplo-stale"}))).status,409);
 const second=await api.fn(request({...cmd,requestId:"sla-exemplo-segundo",expectedVersion:1,expectedToken:fieldOrderFingerprint(saved),policy:{hours:4,calendar:"continuous"}}));
 assert.equal(second.status,200,JSON.stringify(second.body));
 assert.deepEqual(api.saved.serviceOrders[0].fieldSlaHistory,[saved.fieldContractSla]);
});

test("o salvamento genérico não pode inserir ou apagar prazo contratual",()=>{
 const previous=state(),actor={username:"gestor",can:()=>true};
 const copy=structuredClone(previous);
 copy.serviceOrders[0].fieldContractSla={dueAt:"2026-09-11T14:00:00.000Z"};
 assert.throws(()=>prepareOperationalState(previous,copy,actor),e=>e.status===409&&e.code==="OS_CONTRACT_SLA");
 assert.throws(()=>prepareOperationalState(copy,previous,actor),e=>e.status===409&&e.code==="OS_CONTRACT_SLA");
});

test("o QR da etiqueta abre a ficha interna somente na empresa, cliente e unidade da OS",async()=>{
 const base=state();
 base.serviceOrders[0]={...order,customerId:"CLI1",unitId:"U1"};
 base.moduleRecords.Equipamentos=[
  {id:"EQ1",name:"Split teste",customerId:"CLI1",unitId:"U1",permanentLabelCode:"PT-000001",serialNumber:"S-TESTE"},
  {id:"EQ2",name:"Outro local",customerId:"CLI1",unitId:"U2"},
  {id:"EQ3",name:"Outro cliente",customerId:"CLI2",unitId:"U1"},
 ];
 base.serviceOrders.push({id:"OS-OLD",customerId:"CLI1",unitId:"U1",status:"Concluída",equipmentIds:["EQ1"],service:"Higienização",checkOutAt:new Date(Date.now()-86_400_000).toISOString(),fieldMeasurements:{voltage:"220"}});
 const make=selector=>({nextUrl:new URL("https://app.test/api/mobile/orders?"+new URLSearchParams({orderId:"OS-1",...selector}))});
 const api=setup({initialState:base});
 for(const equipmentLabel of ["pt-000001","https://polartech.proar.online/equipamento/PT-000001",
  `https://app.test/equipamento/${createEquipmentLabel("empresa","EQ1","test-label-secret").token}`]){
  const result=await api.get(make({equipmentLabel}));
  assert.equal(result.status,200,JSON.stringify(result.body));
  assert.equal(result.body.equipment.serialNumber,"S-TESTE");assert.equal(result.body.history[0].id,"OS-OLD");
  assert.equal(result.body.condition.reviewAvailable,false);
  assert.deepEqual(result.body.condition.series.find(s=>s.key==="voltage").points.map(p=>[p.orderId,p.value]),[["OS-OLD",220]]);
 }
 const foreign=createEquipmentLabel("other-company","EQ1","test-label-secret").token;
 const good=createEquipmentLabel("empresa","EQ1","test-label-secret").token;
 const badToken=good.slice(0,-1)+(good.endsWith("a")?"b":"a");
 for(const equipmentLabel of [foreign,badToken,createEquipmentLabel("empresa","EQ2","test-label-secret").token,createEquipmentLabel("empresa","EQ3","test-label-secret").token]){
  const result=await api.get(make({equipmentLabel}));assert.equal(result.status,403);assert.equal(result.body.equipment,undefined);
 }
 assert.equal((await api.get(make({equipmentLabel:"https://exemplo.test/equipamento/PT-000001"}))).status,400);
 assert.equal((await api.get(make({equipmentLabel:"PT-000001",equipmentId:"EQ1"}))).status,400);
 assert.equal((await setup({initialState:base,session:{username:"outro",role:"Técnico"}}).get(make({equipmentLabel:"PT-000001"}))).status,403);
 assert.equal(api.saved,undefined);
});

test("fluxo V87: pedido offline reaplicado uma vez, outro supervisor, aprovação não encerra e evidência alterada exige nova conferência",async()=>{
 const initial=state(), now=new Date().toISOString(), image="data:image/png;base64,AAAA";
 initial.serviceOrders[0]={...order,status:"Em andamento",checkInAt:now};
 const api=setup({initialState:initial});
 const technician={username:"tecnico",role:"Técnico"}, supervisor={username:"revisora",role:"Supervisor"};
 const make=(action,serial,data={})=>{
   const row=(api.saved||initial).serviceOrders[0];
   return {...command(),report:undefined,action,requestId:"review-test-"+serial,expectedVersion:row.fieldVersion,expectedToken:fieldOrderFingerprint(row),...data};
 };
 assert.equal((await api.fn(request(make("require-completion-review",1)))).status,403);
 api.setSession(supervisor);
 assert.equal((await api.fn(request(make("require-completion-review",2)))).status,200);
 api.setSession(technician);
 const gps={id:"gps-close-v87-1",capturedAt:now,latitude:-20.8,longitude:-49.5,accuracy:10};
 const evidence={diagnosis:"Sem vazamento",report:"Higienização realizada",equipmentLabelAbsent:true,equipmentLabelAbsentReason:"Etiqueta ilegível",beforePhoto:image,afterPhoto:image,signature:image,signerName:"Cliente",checklist:{checkin:true,equipment:false,beforePhoto:true,afterPhoto:true,signature:true,executedService:true}};
 const pending=JSON.parse(JSON.stringify(make("request-review",3,evidence)));
 assert.equal((await api.fn(request(make("finish",4,{...evidence,point:gps})))).status,409);
 const submitted=await api.fn(request(pending));
 assert.equal(submitted.status,200,JSON.stringify(submitted.body));assert.equal(submitted.body.reviewStatus,"pending");
 assert.equal(submitted.body.completedAt,null);
 const version=api.saved._revision;
 assert.equal((await api.fn(request(pending))).body.replay,true);
 assert.equal(api.saved._revision,version);
 api.setSession({username:"tecnico",role:"Supervisor"});
 assert.equal((await api.fn(request(make("decide-completion-review",5,{approved:true,reason:"Evidências verificadas"})))).status,403);
 api.setSession(supervisor);
 const decided=await api.fn(request(make("decide-completion-review",6,{approved:true,reason:"Evidências verificadas"})));
 assert.equal(decided.status,200,JSON.stringify(decided.body));assert.equal(decided.body.reviewStatus,"accepted");assert.equal(decided.body.completedAt,null);
 api.setSession(technician);
 assert.equal((await api.fn(request(make("finish",7,{report:"Relatório diferente",point:gps})))).status,409);
 const closed=await api.fn(request(make("finish",8,{point:gps})));
 assert.equal(closed.status,200,JSON.stringify(closed.body));assert.equal(closed.body.status,"Concluída");assert.ok(closed.body.completedAt);
});

test("estado genérico não cria, retira, falsifica nem pula a conferência obrigatória",()=>{
 const previous=state();previous.serviceOrders[0].fieldCompletionReviewRequired=true;
 const actor={username:"admin",displayName:"Admin",can:()=>true};
 for(const alteration of [{status:"Concluída"},{fieldCompletionReviewRequired:false},{fieldCompletionReview:{status:"accepted"}},{checkOutAt:"2026-12-18T16:00:00Z"}]){
   const next=structuredClone(previous);Object.assign(next.serviceOrders[0],alteration);
   assert.throws(()=>prepareOperationalState(previous,next,actor),e=>e.code==="OS_COMPLETION_REVIEW");
 }
});

test("mobile preserva o SLA e registra saída sem autorizar WhatsApp, inclusive na repetição",async()=>{
 const api=setup({session:{username:"gestor",role:"Administrador"}});
 const sla={...command(),action:"apply-sla-policy",date:"2026-09-10",time:"08:00",policy:{hours:2,calendar:"continuous"},reason:"Prazo do contrato"};
 const first=await api.fn(request(sla));
 assert.equal(first.status,200,JSON.stringify(first.body));
 const before=structuredClone(api.saved.serviceOrders[0]);
 api.setSession({username:"tecnico",role:"Técnico"});
 const departure={...command(),requestId:"departure-merge-test",action:"on-the-way",expectedVersion:before.fieldVersion,expectedToken:fieldOrderFingerprint(before),notify:false,minutes:20};
 const result=await api.fn(request(departure));
 assert.equal(result.status,200,JSON.stringify(result.body));
 const after=api.saved.serviceOrders[0];
 assert.equal(after.status,"Técnico a caminho");
 assert.equal(after.onTheWayNotice,false);
 assert.equal(after.onTheWayEtaMinutes,20);
 assert.deepEqual(after.fieldContractSla,before.fieldContractSla);
 const revision=api.saved._revision;
 assert.equal((await api.fn(request(departure))).body.replay,true);
 assert.equal(api.saved._revision,revision);
});
