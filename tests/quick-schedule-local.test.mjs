import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {createHash} from "node:crypto";
import {agendaToday} from "../lib/agenda-calendar.ts";
import {candidateQuickSlots,parseQuickSchedule,QuickScheduleInputError} from "../lib/quick-schedule-local.ts";
const requestText="Agendar Maria Rosa - instalação dos dois ar condicionado que está na loja - terça feira que vem";
const now=new Date("2026-12-03T18:00:00Z");
const tech={id:"FUN-1",name:"Técnico QA",employeeRole:"Técnico",status:"Ativo",workdayStart:"08:00",workdayEnd:"17:00"};
const busy={id:"#OS-1",date:"2026-12-08",time:"08:00",employeeId:tech.id,tech:"",estimatedDurationMinutes:150,status:"Agendada"};
test("exact request preserves two appliances and store context and does not invent address/time",()=>{
 const result=parseQuickSchedule(requestText,now);
 assert.equal(result.fields.client.name,"Maria Rosa");
 assert.equal(result.fields.appointment.date,"2026-12-08");
 assert.equal(result.fields.appointment.service,"Instalação");
 assert.equal(result.fields.appointment.equipment,"dois ar condicionado");
 assert.match(result.fields.appointment.notes,/loja/);
 assert.equal(result.fields.appointment.time,null);assert.equal(result.fields.address.street,null);
});
test("explicit address and time survive, while multiple visits and past/invalid dates do not generate bookings",()=>{
 const {fields}=parseQuickSchedule("Agendar Maria Rosa, Rua João Paulo II, 3017, Mirassol - instalação amanhã às 14h30",now);
 assert.equal(fields.address.street,"Rua João Paulo II");assert.equal(fields.address.number,"3017");assert.equal(fields.address.complement,"Mirassol");
 assert.equal(fields.appointment.date,"2026-12-04");assert.equal(fields.appointment.time,"14:30");
 for(const value of ["31/11/2026","2026-12-01","quinta feira"])assert.equal(parseQuickSchedule(`Agendar Maria Rosa - instalar - ${value}`,now).fields.appointment.date,null);
 for(const value of ["reagendar OS-15999","Agendar Maria Rosa instalação terça e quinta","Agendar Maria Rosa retirada e instalação terça","Agendar Maria Rosa terça às 14h e 16h"])assert.throws(()=>parseQuickSchedule(value,now),QuickScheduleInputError);
});
test("native candidates respect explicit working windows, legacy OS occupancy and unknown scope",()=>{
 const date="2026-12-08";
 assert.equal(candidateQuickSlots([busy],[tech],date,"09:00",now).length,0);
 assert.equal(candidateQuickSlots([busy],[tech],date,null,now)[0].time,"10:30");
 assert.equal(candidateQuickSlots([],[{...tech,workdayStart:undefined}],date,null,now).length,0);
 assert.equal(candidateQuickSlots([{...busy,time:""}],[tech],date,null,now).length,0);
 assert.equal(candidateQuickSlots([],[tech,{...tech,id:"FUN-2"}],date,null,now).length,0);
 for(const status of ["Em férias","Afastado","",undefined,"Desconhecido"])assert.equal(candidateQuickSlots([],[{...tech,status}],date,null,now).length,0);
 assert.equal(candidateQuickSlots([],[tech],"2026-12-05","10:00",now).length,0);
 assert.equal(candidateQuickSlots([],[tech],"2026-12-06",null,now).length,0);
});
test("Agenda's actual parse endpoint works without integration credentials and uses native state only",async()=>{
 const source=stripTypeScriptTypes(await readFile(new URL("../app/api/quick-schedule/parse/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 let reads=0,scoped="Administrador";
 const fakeDate=class extends Date{constructor(...args){super(...args.length?args:[now.toISOString()]);}};
 const handler=runInNewContext(source+"\nPOST",{
  Date:fakeDate,NextResponse:{json:Response.json},createHash,agendaToday,parseQuickSchedule,QuickScheduleInputError,candidateQuickSlots,
  requirePermission:()=>({ok:true,session:{companyId:"tenant-fixture",role:scoped}}),hasPermission:()=>true,
  getState:async()=>{reads++;return Response.json({state:{_revision:2,serviceOrders:[busy],moduleRecords:{Funcionários:[tech]}}});},
 });
 const requested={text:async()=>JSON.stringify({text:requestText,now:"1900-01-01"})};
 const result=await (await handler(requested)).json();
 assert.equal(result.mode,"local");assert.equal(result.fields.appointment.date,"2026-12-08");
 assert.equal(result.slots[0].time,"10:30");assert.match(result.requestKey,/^[a-f0-9-]{36}$/);assert.equal(reads,1);
 assert.equal((await (await handler(requested)).json()).requestKey,result.requestKey);
 scoped="Técnico";const restricted=await (await handler(requested)).json();
 assert.equal(restricted.checked,false);assert.deepEqual(restricted.slots,[]);assert.equal(reads,2);
});

test("date and time before contact preserve person, role, organization and quotation intent",()=>{
 const result=parseQuickSchedule("Agendar terça feira 09:00- João Silva porteiro Empresa Exemplo - orçamento de instalação de ar condicionado",new Date("2026-12-12T01:16:00Z"));
 const {client,address,appointment}=result.fields;
 assert.equal(client.name,"João Silva");
 assert.equal(client.contactRole,"porteiro");
 assert.equal(client.organization,"Empresa Exemplo");
 assert.equal(appointment.service,"Vistoria / orçamento");
 assert.equal(appointment.date,"2026-12-15");
 assert.equal(appointment.time,"09:00");
 assert.match(appointment.notes,/instalação de ar condicionado/);
 assert.match(appointment.notes,/Empresa Exemplo/);
 assert.equal(address.street,null);
 assert.equal(address.number,null);
});
test("date-first request without contact does not invent a customer",()=>{
 const {fields}=parseQuickSchedule("Agendar terça feira 09:00 - orçamento de instalação",new Date("2026-12-12T01:16:00Z"));
 assert.equal(fields.client.name,null);
 assert.equal(fields.appointment.service,"Vistoria / orçamento");
});

test("service-first request keeps the contact distinct from the service and requested time",()=>{
 const {fields}=parseQuickSchedule("Visita para orçamento de instalação de ar condicionado, João Santana, 15/12 às 09:00",new Date("2026-12-12T15:00:00Z"));
 assert.equal(fields.client.name,"João Santana");
 assert.equal(fields.appointment.service,"Vistoria / orçamento");
 assert.equal(fields.appointment.date,"2026-12-15");
 assert.equal(fields.appointment.time,"09:00");
 assert.match(fields.appointment.notes,/instalação de ar condicionado/);
});
test("task fragments do not become new customer names",()=>{
 const date=new Date("2026-12-12T15:00:00Z");
 for(const input of ["Visita para orçamento de instalação de ar condicionado 15/12 às 09:00","Agendar visita para orçamento, terça-feira às 09:00"]){
  assert.equal(parseQuickSchedule(input,date).fields.client.name,null);
 }
});

test("pedido de Prefeitura com horário aleatório reconhece cliente, unidade e problema sem inventar endereço",()=>{
 const result=parseQuickSchedule("AGENDAR AMANHA HORARIO ALEATORIO - PREFEITURA MUNICIPAL DE BALSAMO - CEMITERIO MUNICIPAL - AR CONDICIONADO NÃO ESTA FUNCIONANDO",new Date("2026-12-28T16:07:30Z"));
 assert.equal(result.fields.client.name,"PREFEITURA MUNICIPAL DE BALSAMO");
 assert.equal(result.fields.appointment.date,"2026-12-29");
 assert.equal(result.fields.appointment.time,null);
 assert.equal(result.flexibleTime,true);
 assert.equal(result.fields.appointment.service,"Manutenção corretiva");
 assert.match(result.fields.appointment.notes,/Local informado: CEMITERIO MUNICIPAL/);
 assert.match(result.fields.appointment.notes,/AR CONDICIONADO NÃO ESTA FUNCIONANDO/);
 assert.equal(result.fields.address.street,null);
 assert.equal(result.fields.address.number,null);
 const slots=candidateQuickSlots([],[tech],result.fields.appointment.date,result.fields.appointment.time,new Date("2026-12-28T16:07:30Z"));
 assert.equal(slots[0].time,"08:00");
});
test("alias de razão social localiza a entidade, sem considerar nome sozinho vínculo forte",async()=>{
 const {rankScheduleCustomers}=await import("../lib/quick-schedule-matching.ts");
 const matches=rankScheduleCustomers({name:"PREFEITURA MUNICIPAL DE BALSAMO"},[{id:"fixture",name:"MUNICÍPIO DE BÁLSAMO",legalName:"PREFEITURA MUNICIPAL DE BÁLSAMO"}]);
 assert.equal(matches[0].customer.id,"fixture");
 assert.equal(matches[0].kind,"homonym");
});
test("ficha apresenta campos empilhados e primeira opção somente com disponibilidade consultada",async()=>{
 const component=await readFile(new URL("../components/QuickScheduleAssistant.tsx",import.meta.url),"utf8"),css=await readFile(new URL("../app/globals.css",import.meta.url),"utf8");
 assert.match(component,/result\.flexibleTime===true&&result\.checked===true&&verifiedSlots\.length>0\)setSlot\(verifiedSlots\[0\]\)/);
 assert.match(component,/sem confirmar a reserva/);
 assert.match(css,/\.quick-schedule-card \.quick-schedule-data>label\{display:grid!important/);
 assert.match(css,/\.quick-schedule-card \.quick-schedule-data>label :is\(input,select\)\{display:block!important;width:100%!important/);
});

test("unidade Cemitério Municipal é vinculada exclusivamente à Prefeitura selecionada, nunca a outro cliente ou à sede",async()=>{
 const {resolveQuickScheduleLocation,exactQuickScheduleCustomer}=await import("../lib/quick-schedule-matching.ts");
 const prefeitura={id:"prefeitura",name:"PREFEITURA MUNICIPAL DE BALSAMO",address:"SEDE administrativa",status:"Ativo"};
 const outro={id:"outra",name:"OUTRO CLIENTE"};
 const unit={id:"cemiterio",name:"CEMITÉRIO MUNICIPAL",customerId:prefeitura.id,hierarchyLevel:"Unidade",status:"Ativo",address:"Endereço específico"};
 const otherUnit={...unit,id:"outro",customerId:outro.id};
 assert.equal(exactQuickScheduleCustomer("PREFEITURA MUNICIPAL DE BÁLSAMO",[prefeitura,outro]).id,prefeitura.id);
 assert.equal(exactQuickScheduleCustomer(prefeitura.name,[prefeitura,{...prefeitura,id:"duplicate"}]),null);
 assert.equal(resolveQuickScheduleLocation(prefeitura,"CEMITERIO MUNICIPAL",[otherUnit],[prefeitura,outro]),null);
 const linked=resolveQuickScheduleLocation(prefeitura,"CEMITERIO MUNICIPAL",[otherUnit,unit],[prefeitura,outro]);
 assert.equal(linked.customerId,prefeitura.id);
 assert.equal(linked.structureId,unit.id);
 assert.equal(linked.address,"Endereço específico");
 assert.equal(resolveQuickScheduleLocation(prefeitura,unit.name,[{...unit,address:""}],[prefeitura]).address,"");
 assert.equal(resolveQuickScheduleLocation(prefeitura,unit.name,[unit,{...unit,id:"duplicada"}],[prefeitura]),null);
 assert.equal(resolveQuickScheduleLocation(prefeitura,unit.name,[{...unit,status:"Inativo"}],[prefeitura]),null);
});
test("revisão da OS recebe estrutura exata e abre cadastro interno quando unidade não existe",async()=>{
 const source=await readFile(new URL("../app/page.tsx",import.meta.url),"utf8"),component=await readFile(new URL("../components/QuickScheduleAssistant.tsx",import.meta.url),"utf8");
 assert.match(component,/requestedLocationName:locationName.trim\(\)\|\|undefined,structureId:useExisting\?matchedLocation\?\.structureId/);
 assert.match(source,/const seedNode=seedNodes.find\(node=>node.id===initialOrderSeed\?\.structureId&&!node.issue&&node.record.customerId===seedCustomer\?\.id/);
 assert.match(source,/useState\(Boolean\(seedCustomer&&requestedSite&&!seedLocation\)\)/);
 assert.match(source,/requestedSite&&status==="Agendada"&&!hierarchyLocation\?\.structureId/);
});

test("agenda semanal realça nome do cliente sem truncar e respeita tema claro e alto contraste",async()=>{
 const component=await readFile(new URL("../components/OperationalAgenda.tsx",import.meta.url),"utf8"),css=await readFile(new URL("../components/OperationalAgenda.module.css",import.meta.url),"utf8");
 assert.match(component,/compact&&<strong className=\{styles.eventClient\}>\{currentClient\}<\/strong>/);
 assert.match(component,/toLocaleUpperCase\("pt-BR"\)/);
 const rule=css.slice(css.indexOf("/* Identificação do cliente: destaque compacto"));
 assert.match(rule,/html:not\(\[data-proar-high-contrast="true"\]\)/);
 assert.match(rule,/\.event\.compact \.eventClient\{[\s\S]*font-weight:800!important/);
 assert.match(rule,/data-proar-system-theme="light"/);
 assert.match(rule,/\.week \.event\.compact \.eventClient\{\s*display:block!important;-webkit-line-clamp:unset;overflow:visible;white-space:normal;overflow-wrap:anywhere/);
});

test("agenda grifa apenas agendado em verde; horário definido e referência da OS são roxos",async()=>{
 const component=await readFile(new URL("../components/OperationalAgenda.tsx",import.meta.url),"utf8"), css=await readFile(new URL("../components/OperationalAgenda.module.css",import.meta.url),"utf8");
 assert.equal(component.split('data-agenda-scheduled={/^agendad[oa]$/i.test(status.label)?"true":undefined}').length,3);
 const rules=css.slice(css.indexOf("/* Agenda: pílulas semânticas"));
 assert.ok(rules.includes('.eventStatus[data-agenda-scheduled="true"]'));
 assert.ok(rules.includes("background:#103b2e!important;color:#bbf7d0!important"));
 assert.ok(rules.includes(".timeChip:not(.timeMissing)"));
 assert.ok(rules.includes(".eventTime .eventOrderRef"));
 assert.ok(rules.includes("background:#35234f!important;color:#ede9fe!important"));
 assert.ok(rules.includes('data-proar-system-theme="light"'));
 assert.ok(rules.split("\n").filter(line=>line.includes(":global")).every(line=>line.includes('not([data-proar-high-contrast="true"])')));
});

test("agendamento rápido identifica DDD junto ao celular e mantém o endereço e sintoma",()=>{
 const {fields}=parseQuickSchedule("agendar, CLIENTE TESTE - 1798126-3978 - RUA EXEMPLO 2425 - AR CONDICIONADO NÃO ESTA GELANDO",now);
 assert.equal(fields.client.name,"CLIENTE TESTE");
 assert.equal(fields.client.phone,"(17) 98126-3978");
 assert.equal(fields.address.street,"RUA EXEMPLO");assert.equal(fields.address.number,"2425");
 assert.equal(fields.appointment.service,"Manutenção corretiva");
 assert.match(fields.appointment.notes,/AR CONDICIONADO NÃO ESTA GELANDO/);
});
test("telefone brasileiro em formatos comuns é normalizado sem confundir CPF ou CEP",()=>{
 for(const [phone,expected] of [["17981263978","(17) 98126-3978"],["17 98126-3978","17 98126-3978"],["(17)98126-3978","(17) 98126-3978"],["+55 17 98126-3978","+55 17 98126-3978"],["5517981263978","(17) 98126-3978"],["WhatsApp: 1798126-3978","(17) 98126-3978"]]){
  assert.equal(parseQuickSchedule("Agendar CLIENTE TESTE - "+phone+" - manutenção amanhã",now).fields.client.phone,expected);
 }
 assert.equal(parseQuickSchedule("Agendar CLIENTE TESTE - 1732535688 - higienização",now).fields.client.phone,"(17) 3253-5688");
 assert.equal(parseQuickSchedule("Agendar CLIENTE TESTE - CPF: 17981263978 - RUA EXEMPLO 2425 - CEP 15138-010 - manutenção",now).fields.client.phone,null);
 assert.equal(parseQuickSchedule("Agendar CLIENTE TESTE - Rua Exemplo 2425 - CEP 15138-010 - manutenção",now).fields.client.phone,null);
 assert.equal(parseQuickSchedule("Agendar CLIENTE TESTE - Rua Exemplo 2425 - telefone 1798126-3978 - manutenção",now).fields.address.number,"2425");
});
test("telefone extraído participa do vínculo de cadastro existente com o mesmo número",async()=>{
 const {rankScheduleCustomers}=await import("../lib/quick-schedule-matching.ts");
 const {fields}=parseQuickSchedule("Agendar CLIENTE TESTE - 1798126-3978 - manutenção",now);
 const matches=rankScheduleCustomers(fields.client,[{id:"fixture-1",name:"CLIENTE TESTE",phone:"+55 17 98126-3978"},{id:"fixture-2",name:"OUTRO CLIENTE",phone:"(17) 99999-9999"}]);
 assert.equal(matches[0].customer.id,"fixture-1");assert.equal(matches[0].phoneMatch,true);assert.equal(matches[0].kind,"strong");
});

test("nova OS exibe cliente principal, unidade/setor e sala lado a lado sem duplicar a seleção",async()=>{
 const source=await readFile(new URL("../app/page.tsx",import.meta.url),"utf8"),css=await readFile(new URL("../app/globals.css",import.meta.url),"utf8"),search=await readFile(new URL("../components/CustomerLocationSearch.tsx",import.meta.url),"utf8");
 assert.match(source,/className="os-create-identity-row" aria-label="Cliente, unidade e ambiente"/);
 assert.match(source,/value=\{selectedClient\} showCustomerName onClear=/);
 assert.match(source,/value=\{orderParentId\}/);
 assert.match(source,/event.target.value\|\|orderParentId/);
 assert.match(css,/\.os-create-identity-row\{display:grid;grid-template-columns:minmax\(0,1\.45fr\) minmax\(0,1fr\) minmax\(0,1fr\)/);
 assert.match(search,/setQuery\(showCustomerName\?option.customer.name:option.name\)/);
});
test("sala de unidade sem setor continua disponível e pertence apenas ao cliente",async()=>{
 const {orderSectorLocationOptions}=await import("../lib/order-location-options.ts");
 const client={id:"a",name:"CLIENTE A"},other={id:"b",name:"CLIENTE B"};
 const records=[{id:"u",name:"Unidade",customerId:"a",hierarchyLevel:"Unidade",status:"Ativo"},{id:"r",name:"Sala",customerId:"a",parentId:"u",hierarchyLevel:"Sala",status:"Ativo"},{id:"other",name:"Outra sala",customerId:"b",hierarchyLevel:"Sala",status:"Ativo"}];
 const options=orderSectorLocationOptions(client,records,[client,other],"","u");
 assert.deepEqual(options.rooms.map(node=>node.id),["r"]);
});

test("resumo da OS não espalha cartões da coluna principal para igualar a altura da lateral",async()=>{
 const css=await readFile(new URL("../components/service-order-workspace.css",import.meta.url),"utf8");
 const rules=css.slice(css.indexOf("/* Resumo da OS: cada coluna tem altura natural"));
 assert.match(rules,/\.os-summary-grid\{align-items:start\}/);
 assert.match(rules,/\.os-summary-grid :is\(\.os-main-column,\.os-side-column\)\{align-content:start;align-items:start;grid-auto-rows:max-content;min-width:0;gap:10px\}/);
 assert.match(rules,/min-width:901px\) and \(pointer:fine\) and \(forced-colors:none\)/);
 assert.match(rules,/\.os-form-grid :is\(input,select\)\{min-height:38px/);
});
