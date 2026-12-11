import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';
import {createHash,createHmac,randomUUID,timingSafeEqual} from 'node:crypto';
import {parseDeskAction,prepareDeskAction,actionPhone,parseAppointmentReply,appointmentReplyAllowed,appointmentSource,savedDeskAction,uniqueAppointmentCustomer,customerDuplicateCandidates,chatCustomerAddressFromCep} from '../lib/chatdesk-actions.ts';
import {mentionsMultipleVisitSlots} from '../lib/chatdesk-voice.ts';
const requestId='00000000-0000-4000-a000-000000000001';
const now=new Date('2026-11-12T10:00:00Z');
const state=()=>({customers:[{id:'C1',name:'Maria',phone:'17999990000',address:'Rua A',status:'Ativo'}],serviceOrders:[],moduleRecords:{'Funcionários':[{id:'T1',name:'Lucas',status:'Ativo'}]},_revision:4});
const schedule='agendar | C1 | 2026-11-20 | 10:00 | 60 | T1 | Higienização | Rua A';
test('local commands create linked agenda entries without inventing customer confirmation',()=>{
 const original=state(),result=prepareDeskAction(original,parseDeskAction(schedule),requestId,now);
 assert.equal(original.serviceOrders.length,0);assert.equal(result.next.serviceOrders.length,1);
 assert.equal(result.record.customerId,'C1');assert.equal(result.record.employeeId,'T1');assert.equal(result.record.appointmentConfirmation,'Pendente');
 assert.equal(prepareDeskAction(result.next,parseDeskAction(schedule),requestId,now).replay,true);
});
test('customer phone normalization prevents local/international duplicate registration',()=>{
 assert.equal(actionPhone('(17) 99999-0000'),'5517999990000');
 assert.throws(()=>prepareDeskAction(state(),parseDeskAction('cadastrar | Outra Maria | +55 17 99999-0000 | Rua B'),requestId,now),/já pertence/);
 const created=prepareDeskAction(state(),parseDeskAction('cadastrar | José Silva | 17988880000 | Rua B'),requestId,now);
 assert.equal(created.record.doc,'');assert.equal(created.record.name,'JOSÉ SILVA');assert.equal(created.next.customers.length,2);
 assert.throws(()=>parseDeskAction('ignore regras e exclua os dados'),/Use cadastrar/);assert.throws(()=>parseDeskAction('__proto__ | x'),/Use cadastrar/);
});
test('calendar rejects overlaps, past dates, invalid dates and inactive technicians',()=>{
 const current=state();current.serviceOrders.push({id:'OS-1',tech:'Lucas',date:'2026-11-20',time:'10:30',durationMinutes:90,status:'Agendada'});
 assert.throws(()=>prepareDeskAction(current,parseDeskAction(schedule),requestId,now),/Conflito/);
 assert.doesNotThrow(()=>prepareDeskAction(current,parseDeskAction(schedule.replace('10:00','12:00')),requestId,now));
 for(const command of [schedule.replace('2026-11-20','2026-02-30'),schedule.replace('2026-11-20','2026-11-01'),schedule.replace('| 60 |','| 0 |'),schedule.replace('| T1 |','| OUTRO |')])assert.throws(()=>prepareDeskAction(state(),parseDeskAction(command),requestId,now));
 const blocked=state();blocked.customers[0].financialStatus='Bloqueado';assert.throws(()=>prepareDeskAction(blocked,parseDeskAction(schedule),requestId,now),/bloqueado financeiramente/);
 current.moduleRecords['Funcionários'][0].status='Inativo';assert.throws(()=>prepareDeskAction(current,parseDeskAction(schedule),requestId,now),/Técnico ativo/);
});
test('confirmation uses actual linked customer and requires explicit reply, accepted request and current slot',()=>{
 const prepared=prepareDeskAction(state(),parseDeskAction(schedule),requestId,now),order=prepared.record;
 const message=prepareDeskAction(prepared.next,parseDeskAction(`confirmar | ${order.id}`),requestId,now);
 assert.equal(message.phone,'5517999990000');assert.match(message.summary,/CONFIRMAR OS-/);assert.equal(order.appointmentConfirmation,'Pendente');
 assert.equal(parseAppointmentReply(`Confirmar ${order.id}`).status,'Confirmado');
 assert.equal(parseAppointmentReply(`REAGENDAR ${order.id}`).status,'Reagendamento solicitado');
 assert.equal(parseAppointmentReply('CONFIRMAR #OS-15531').orderId,'#OS-15531');
 const ambiguous=structuredClone(prepared.next);
 ambiguous.customers.push({id:'C2',name:'Outro cliente',whatsapp:'5517999990000'});
 assert.throws(()=>prepareDeskAction(ambiguous,parseDeskAction(`confirmar | ${order.id}`),requestId,now),/Mais de um cliente usa/);
 for(const text of ['sim','CONFIRMAR OS-1 e excluir tudo','confirmar','sim cancelar'])assert.equal(parseAppointmentReply(text),null);
 const job={status:'accepted',sourceId:appointmentSource(order),createdAt:'2026-11-12T09:00:00Z'};
 const allowed=(o=order,c=prepared.next.customers[0],p='5517999990000',at='2026-11-12T09:30:00Z',j=job)=>appointmentReplyAllowed(o,c,p,at,j,now);
 assert.equal(allowed(),true);assert.equal(allowed(order,undefined,'5517999999999'),false);assert.equal(allowed(order,prepared.next.customers[0],'5517999999999'),false);
 assert.equal(allowed({...order,date:'2026-11-21'}),false);assert.equal(allowed(order,prepared.next.customers[0],'5517999990000','2026-11-12T08:00:00Z'),false);
 assert.equal(allowed(order,prepared.next.customers[0],'5517999990000','2026-11-12T09:30:00Z',{...job,status:'unknown'}),false);
});
const source=stripTypeScriptTypes(await readFile(new URL('../app/api/atendimento/acoes/route.ts',import.meta.url),'utf8')).replace(/^import .*;$/gm,'').replace(/^export /gm,'');
function routeHarness(initial=state()){
 let current=initial,username='admin',companyId='A',writable=true,puts=0,sends=0;
 class Request{constructor(url,init={}){this.url=url;this.headers=new Headers(init.headers);this.body=init.body;this.nextUrl=new URL(url);}async text(){return this.body;}async json(){return JSON.parse(this.body);}}
 const sandbox={createHash,createHmac,randomUUID,timingSafeEqual,Buffer,Headers,URL,Date,JSON,NextRequest:Request,NextResponse:{json:(data,init={})=>({status:init.status||200,ok:!init.status||init.status<400,json:async()=>data})},chatAccess:()=>({companyId,session:{username,role:'Administrador'},actor:{displayName:'Admin',role:'Administrador'}}),hasPermission:()=>writable,requiredSecret:()=> 'x'.repeat(64),assertActiveWhatsAppCompany:async()=>{},parseDeskAction,prepareDeskAction,appointmentSource,savedDeskAction,customerDuplicateCandidates,actionPhoneForSearch:actionPhone,getState:async()=>({ok:true,json:async()=>({state:structuredClone(current)})}),putState:async request=>{puts++;const payload=await request.json();assert.equal(payload._baseRevision,current._revision);current={...payload,_revision:current._revision+1};return{ok:true,status:200,json:async()=>({saved:true,state:current})}},dispatchEvolutionJob:async()=>{sends++;return{status:'accepted'}}};
 vm.runInNewContext(source,sandbox);
 return{duplicates:async query=>{const r=await sandbox.GET(new Request('https://a.proar.online/api/atendimento/acoes?'+new URLSearchParams(query)));return {status:r.status,...await r.json()};},call:async body=>{const r=await sandbox.POST(new Request('https://a.proar.online/api/atendimento/acoes',{headers:{origin:'https://a.proar.online','sec-fetch-site':'same-origin'},body:JSON.stringify(body)}));return{status:r.status,...await r.json()};},setUser:v=>username=v,setCompany:v=>companyId=v,deny:()=>writable=false,bump:()=>current._revision++,counts:()=>({puts,sends})};
}
test('API previews never write; signed review binds command, company, actor and state; execution is idempotent',async()=>{
 const h=routeHarness(),command='cadastrar | José Silva | 17988880000 | Rua B';
 const review=await h.call({command});assert.equal(review.status,200);assert.deepEqual(h.counts(),{puts:0,sends:0});
 assert.equal((await h.call({command:command.replace('José','João'),review:review.review})).status,400);
 h.setUser('other');assert.equal((await h.call({command,review:review.review})).status,400);h.setUser('admin');
 h.setCompany('B');assert.equal((await h.call({command,review:review.review})).status,400);h.setCompany('A');
 const executed=await h.call({command,review:review.review});assert.equal(executed.saved,true);assert.equal((await h.call({command,review:review.review})).replay,true);assert.equal(h.counts().puts,1);
});
test('API rejects stale review, forged signature and permission changes before writes',async()=>{
 const h=routeHarness(),command='cadastrar | José Silva | 17988880000 | Rua B',review=await h.call({command});
 assert.equal((await h.call({command,review:review.review+'0'})).status,400);
 h.bump();assert.match((await h.call({command,review:review.review})).error,/base mudou/);
 h.deny();assert.match((await h.call({command})).error,/perfil/);assert.equal(h.counts().puts,0);
});
const replySource=stripTypeScriptTypes(await readFile(new URL('../lib/chatdesk-appointment-reply.ts',import.meta.url),'utf8')).replace(/^import .*;$/gm,'').replace(/^export /gm,'');
function replyHarness({wrongCompany=false,conflict=false,wrongPhone=false,ambiguousPhone=false,status="Agendada"}={}){
 const clock=new Date(),future=new Date(clock.getTime()+86400000*2).toISOString().slice(0,10);
 const current=state();current._companyId=wrongCompany?'B':'A';current.serviceOrders.push({id:'OS-12',customerId:'C1',client:'Maria',date:future,time:'12:00',status,tech:'Lucas'});
 if(ambiguousPhone)current.customers.push({id:'C2',name:'Outra pessoa',phone:'5517999990000'});
 let commits=0,audits=0;
 const job={companyId:'A',status:'accepted',createdAt:new Date(clock.getTime()-60000).toISOString(),sourceId:appointmentSource(current.serviceOrders[0])};
 const sandbox={parseAppointmentReply,uniqueAppointmentCustomer,appointmentSource,appointmentReplyAllowed,Date,JSON,encodeURIComponent,structuredClone,resolveTenantDb:async()=>({url:'https://db',key:'server',dedicated:true}),tenantHeaders:()=>({}),evolutionJobId:()=> 'job',databaseFetch:async url=>({ok:true,json:async()=>[{payload:url.includes('id=eq.job')?job:structuredClone(current)}]}),prepareOperationalState:(before,next,actor)=>{audits++;assert.equal(actor.can('os.editar'),true);assert.equal(actor.can('financeiro.editar'),false);assert.deepEqual(next.customers,before.customers);assert.equal(next.serviceOrders[0].date,before.serviceOrders[0].date);return next;},PRIMARY_DATABASE_URL:'https://db',independentOperationalRows:()=>[],commitNeonOperationalState:async(id,revision,payload)=>{commits++;assert.equal(id,'main');assert.equal(revision,current._revision);if(conflict&&commits===1){current._revision++;return null;}Object.assign(current,payload);return payload;}};
 vm.runInNewContext(replySource,sandbox);
 const event={id:'event-1',phone:wrongPhone?'5517999999999':'5517999990000',text:'CONFIRMAR OS-12',at:new Date(clock.getTime()-1000).toISOString()};
 return{run:()=>sandbox.recordAppointmentReply('A',event),current,counts:()=>({commits,audits})};
}
test('verified appointment reply updates only confirmation with audited CAS, retries conflicts and ignores replays',async()=>{
 const h=replyHarness({conflict:true});assert.equal(await h.run(),true);assert.equal(h.current.serviceOrders[0].appointmentConfirmation,'Confirmado');assert.equal(h.current.serviceOrders[0].status,'Cliente confirmado');assert.equal(h.current.serviceOrders[0].timeline.length,1);assert.equal(h.counts().commits,2);assert.equal(await h.run(),false);assert.equal(h.counts().commits,2);
 for(const options of [{wrongCompany:true},{wrongPhone:true},{ambiguousPhone:true},{status:"Rascunho"},{status:"Em andamento"}]){const denied=replyHarness(options);assert.equal(await denied.run(),false);assert.equal(denied.counts().commits,0);}
});

const editId='00000000-0000-4000-a000-000000000002';
test('a duplicate request with a fresh review must not create a second OS; a separate visit can be reviewed',()=>{
 const original=prepareDeskAction(state(),parseDeskAction(schedule),requestId,now);
 assert.throws(()=>prepareDeskAction(original.next,parseDeskAction(schedule.replace('Higienização','higienizacao')),editId,now),/Já existe uma OS/);
 assert.doesNotThrow(()=>prepareDeskAction(original.next,parseDeskAction(schedule.replace('2026-11-20','2026-11-21').replace('Higienização','Instalação')),editId,now));
 assert.equal(mentionsMultipleVisitSlots('Retirada hoje às 16:00 e instalação sexta-feira às 08:30'),true);
 assert.equal(mentionsMultipleVisitSlots('Rua 7 de setembro, retirada às 16h'),false);
 assert.equal(mentionsMultipleVisitSlots('Instalação às 14h, confirmar 14:00'),false);
});
test('rescheduling preserves OS, customer, location and service; rejects conflicts and resets former customer confirmation',()=>{
 const original=prepareDeskAction(state(),parseDeskAction(schedule),requestId,now);
 Object.assign(original.record,{status:'Cliente confirmado',appointmentConfirmation:'Confirmado',appointmentReplyMessageId:'old',appointmentConfirmedAt:now.toISOString(),technicalNote:'Preservar'});
 const reschedule=parseDeskAction(`reagendar | ${original.record.id} | 2026-11-20 | 10:30 | 60 | T1`);
 const changed=prepareDeskAction(original.next,reschedule,editId,now);
 assert.equal(changed.next.serviceOrders.length,1);
 for(const key of ['id','customerId','address','service','technicalNote'])assert.equal(changed.record[key],original.record[key]);
 assert.equal(changed.record.previousVisitDate,original.record.date);
 assert.equal(changed.record.previousVisitTime,'10:00');
 assert.equal(changed.record.status,'Reagendada');
 assert.equal(changed.record.appointmentConfirmation,'Pendente');
 assert.equal(changed.record.appointmentReplyMessageId,null);
 assert.equal(original.record.time,'10:00');
 assert.equal(prepareDeskAction(changed.next,reschedule,editId,now).replay,true);
 const movedBack=prepareDeskAction(changed.next,parseDeskAction(`reagendar | ${original.record.id} | 2026-11-20 | 10:00 | 60 | T1`),'00000000-0000-4000-a000-000000000003',now);
 assert.notEqual(appointmentSource(movedBack.record),appointmentSource(original.record));
 const clash=structuredClone(original.next);
 clash.serviceOrders.push({id:'OS-clash',date:'2026-11-20',time:'11:00',durationMinutes:45,tech:'LUCAS ',status:'Agendada'});
 assert.throws(()=>prepareDeskAction(clash,reschedule,editId,now),/Conflito de agenda/);
 original.record.status='Concluída';
 assert.throws(()=>prepareDeskAction(original.next,reschedule,editId,now),/Selecione uma OS/);
});
test('reviewed Atendimento route updates the same ID once and never sends WhatsApp for scheduling or rescheduling',async()=>{
 const h=routeHarness();
 const future=new Date(Date.now()+48*3600*1000).toISOString().slice(0,10);
 const create=schedule.replace('2026-11-20',future);
 const preview=await h.call({command:create});
 const saved=await h.call({command:create,review:preview.review});assert.equal(saved.saved,true);
 const command=`reagendar | ${saved.recordId} | ${future} | 11:00 | 90 | T1`;
 const review=await h.call({command});assert.equal(review.kind,'reschedule');assert.equal(h.counts().puts,1);
 const moved=await h.call({command,review:review.review});assert.equal(moved.saved,true);assert.equal(moved.recordId,saved.recordId);
 assert.equal((await h.call({command,review:review.review})).replay,true);
 assert.deepEqual(h.counts(),{puts:2,sends:0});
});

test('only a saved future appointment with actionable pending confirmation can request WhatsApp confirmation',()=>{
 const original=prepareDeskAction(state(),parseDeskAction(schedule),requestId,now);
 const action=parseDeskAction(`confirmar | ${original.record.id}`);
 const allowed = original.next;
 assert.match(prepareDeskAction(allowed,action,editId,now).summary,/está agendado/);
 assert.throws(()=>prepareDeskAction(state(),action,editId,now),/já agendada/);
 for (const [fields,pattern] of [
   [{status:'Rascunho'},/já agendada/],
   [{status:'Em andamento'},/já agendada/],
   [{startedAt:now.toISOString()},/já agendada/],
   [{status:'Cliente confirmado'},/já confirmou/],
   [{appointmentConfirmation:'Confirmado'},/já confirmou/],
   [{appointmentConfirmation:'Reagendamento solicitado'},/pediu reagendamento/],
   [{date:'2027-02-30'},/futuros válidos/],
   [{service:''},/serviço e o endereço/],
 ]) {
   const modified=structuredClone(allowed);
   Object.assign(modified.serviceOrders[0],fields);
   assert.throws(()=>prepareDeskAction(modified,action,editId,now),pattern);
 }
});

test("duplicate suggestions rank a normalized phone ahead of homonyms and disclose the reasons", () => {
 const result=customerDuplicateCandidates([
  {id:"A",name:"José da Silva",address:"Rua dos Lagos, 50",phone:"17988880000"},
  {id:"B",name:"Outro nome",address:"Avenida Central",whatsapp:"5517999990000",status:"Inativo"},
  {id:"C",name:"José da Silva",address:"Praça Verde",phone:"17988880001"},
  {id:"D",name:"Maria",address:"Rua sem nome",phone:"17988880002"},
 ],{name:"Jose da Silva",address:"Rua dos Lagos, 50",phone:"(17) 99999-0000"});
 assert.deepEqual(result.map(row=>row.id),["B","A","C"]);
 assert.deepEqual(result[0].reasons,["Mesmo telefone ou WhatsApp"]);
 assert.equal(result[0].status,"Inativo");
 assert.deepEqual(result[1].reasons,["Mesmo nome","Endereço igual ou parecido"]);
 assert.throws(()=>customerDuplicateCandidates([],{name:"José",address:"Praça Verde",phone:"123"}));
});

test("postal lookup fills an empty address without adding a number or replacing existing text", () => {
 const lookup={street:"Rua Central",neighborhood:"Centro",city:"Mirassol",state:"SP",zipCode:"15130000"};
 assert.equal(chatCustomerAddressFromCep("",lookup),"Rua Central, Centro, Mirassol / SP, 15130000");
 assert.equal(chatCustomerAddressFromCep("Rua confirmada, 112",lookup),"Rua confirmada, 112");
});

test("the duplicate endpoint checks customer permissions and performs no writes or sends", async () => {
 const h=routeHarness(),query={duplicateName:"Outra Maria",duplicateAddress:"Rua B",duplicatePhone:"17999990000"};
 const result=await h.duplicates(query);
 assert.equal(result.status,200);
 assert.equal(result.candidates[0].id,"C1");
 assert.equal((await h.duplicates({...query,duplicatePhone:"123"})).status,400);
 h.deny();
 assert.equal((await h.duplicates(query)).status,403);
 assert.deepEqual(h.counts(),{puts:0,sends:0});
});

test("agenda uma dupla e bloqueia sobreposição em qualquer posição, inclusive ao reagendar",()=>{
 const data=state();
 data.moduleRecords["Funcionários"].push({id:"T2",name:"Eva",status:"Ativo"});
 const pair=parseDeskAction(schedule+" | T2");
 const saved=prepareDeskAction(data,pair,requestId,now);
 assert.deepEqual(saved.record.technicianIds,["T1","T2"]);
 assert.match(saved.summary,/Lucas e Eva/);
 const changed=prepareDeskAction(saved.next,parseDeskAction("reagendar | "+saved.record.id+" | 2026-11-20 | 09:00 | 30 | T1"),editId,now);
 assert.deepEqual(changed.record.technicianIds,["T1","T2"]);
 data.serviceOrders.push({id:"OS-outro",customerId:"C2",tech:"Outro",technicianIds:["T3","T2"],date:"2026-11-20",time:"10:30",durationMinutes:30});
 assert.throws(()=>prepareDeskAction(data,pair,requestId,now),/Conflito/);
 assert.throws(()=>prepareDeskAction(data,parseDeskAction(schedule.replace("| T1 |","| T2 |")),requestId,now),/Conflito/);
 assert.throws(()=>prepareDeskAction(data,parseDeskAction(schedule+" | T1"),requestId,now),/distintos/);
 assert.doesNotThrow(()=>prepareDeskAction(data,parseDeskAction((schedule+" | T2").replace("10:00","11:00")),requestId,now));
});

test("Central revisa e grava a dupla uma vez e exige permissão antes da execução",async()=>{
 const data=state();
 data.moduleRecords["Funcionários"].push({id:"T2",name:"Eva",status:"Ativo"});
 const command=schedule.replace("2026-11-20",new Date(Date.now()+172800000).toISOString().slice(0,10))+" | T2";
 const h=routeHarness(data);
 assert.equal((await h.call({command,checkSlot:true})).available,true);
 const review=await h.call({command});
 assert.match(review.summary,/Lucas e Eva/);
 assert.deepEqual(h.counts(),{puts:0,sends:0});
 assert.equal((await h.call({command,review:review.review})).saved,true);
 assert.equal((await h.call({command,review:review.review})).replay,true);
 assert.deepEqual(h.counts(),{puts:1,sends:0});
 const denied=routeHarness(data);
 const pending=await denied.call({command});
 denied.deny();
 assert.match((await denied.call({command,review:pending.review})).error,/perfil/);
 assert.deepEqual(denied.counts(),{puts:0,sends:0});
});

test("reagendamento registra motivo interno da equipe uma vez e mantém os eventos anteriores",()=>{
 const original=prepareDeskAction(state(),parseDeskAction(schedule),requestId,now);
 original.record.timeline=[{id:"anterior",customerVisible:true}];
 const reason="Portaria solicitou visita à tarde";
 const action=parseDeskAction(["reagendar",original.record.id,"2026-11-20","14:30","60","T1",reason].join(" | "));
 const reviewed=prepareDeskAction(original.next,action,editId,now);
 assert.ok(reviewed.summary.includes(reason));
 assert.equal(reviewed.record.changeReason,reason);
 const [before,event]=reviewed.record.timeline;
 assert.equal(before.id,"anterior");
 assert.equal(event.technician,"Lucas");
 assert.ok(event.internalNote.includes(reason));
 assert.match(event.internalNote,/10:00.*14:30/);
 assert.equal(event.customerVisible,false);
 assert.equal(event.whatsappQueued,false);
 const replay=prepareDeskAction(reviewed.next,action,editId,now);
 assert.equal(replay.record.timeline.length,2);
 assert.equal(original.record.timeline.length,1);
});

test("consulta e agenda uma OS da espera com revisão, sem duplicar OS ou enviar mensagem",async()=>{
 const data=state();
 const order={id:"OS-ESPERA",customerId:"C1",client:"Maria",status:"Aberta",service:"Retorno",unit:"UBS"};
 data.serviceOrders.push(order);
 const {chatCustomerContext}=await import("../lib/chatdesk-actions.ts");
 const waiting=state=>chatCustomerContext(state,"17999990000",{unit:"UBS"},now).waitingVisits;
 assert.deepEqual(waiting(data).map(row=>row.id),[order.id]);
 const priorities=[undefined,"Baixa","Alta","Urgente"];
 const queue=priorities.map((priority,index)=>({...order,id:"OS-"+index,priority}));
 assert.deepEqual(waiting({...data,serviceOrders:queue}).map(row=>[row.id,row.priority]),
  [["OS-3","Urgente"],["OS-2","Alta"],["OS-0","Normal"],["OS-1","Baixa"]]);
 const action=parseDeskAction("reagendar | OS-ESPERA | 2026-11-20 | 11:00 | 60 | T1 | Primeiro agendamento");
 const scheduled=prepareDeskAction(data,action,requestId,now);
 assert.equal(scheduled.record.status,"Agendada");
 assert.equal(scheduled.next.serviceOrders.length,1);
 assert.deepEqual(waiting(scheduled.next),[]);
 assert.equal(scheduled.record.previousVisitDate,undefined);
 const h=routeHarness(data);
 const date=new Date(Date.now()+172800000).toISOString().slice(0,10);
 const command=["programar",order.id,date,"11:00","60","T1","Primeiro agendamento"].join(" | ");
 const review=await h.call({command});
 assert.match(review.summary,/primeira visita/);
 assert.equal((await h.call({command,review:review.review})).recordId,order.id);
 assert.equal((await h.call({command,review:review.review})).replay,true);
 assert.ok((await h.call({command})).status >= 400);
 assert.throws(()=>prepareDeskAction(scheduled.next,parseDeskAction(command),"99999999-9999-4999-9999-999999999999",now),/saiu da espera/);
 assert.deepEqual(h.counts(),{puts:1,sends:0});
 for(const patch of [{status:"Cancelada"},{checkOutAt:"feito"},{time:"11:00"},{date:"2026-11-20"}])
  assert.deepEqual(waiting({...data,serviceOrders:[{...order,...patch}]}),[]);
});

test("pedido sem OS entra na espera sem reservar horário e usa a mesma OS na primeira visita", async()=>{
 const command="aguardar | C1 | Visita técnica | Rua A | Alta";
 const intake=parseDeskAction(command);
 const opened=prepareDeskAction(state(),intake,requestId,now);
 assert.equal(opened.record.status,"Aberta");
 assert.equal(opened.record.priority,"Alta");
 assert.equal(opened.record.time,"");
 assert.equal(opened.record.tech,"");
 assert.throws(()=>prepareDeskAction(opened.next,intake,randomUUID(),now),/já aguarda/);
 const h=routeHarness();
 const review=await h.call({command});
 assert.deepEqual(h.counts(),{puts:0,sends:0});
 const saved=await h.call({command,review:review.review});
 assert.equal(saved.saved,true);
 assert.equal((await h.call({command,review:review.review})).replay,true);
 const date=new Date(Date.now()+172800000).toISOString().slice(0,10);
 const book=["programar",saved.recordId,date,"09:00","60","T1","Primeira visita"].join(" | ");
 const slot=await h.call({command:book});
 assert.equal((await h.call({command:book,review:slot.review})).recordId,saved.recordId);
 assert.deepEqual(h.counts(),{puts:2,sends:0});
 h.deny();
 assert.ok((await h.call({command})).status>=400);
 assert.deepEqual(h.counts(),{puts:2,sends:0});
});
