// Browser regression on the actual built OS and synthetic browser-only API data.
// All requests outside the local test server are rejected, all API mutations mocked.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
import {mkdir} from "node:fs/promises";

const base="http://127.0.0.1:3107";
const company={id:"layout-fixture",legalName:"Empresa fictícia de teste",tradeName:"Layout fixture",cnpj:"",city:"Exemplo",state:"SP",phone:"",email:"",address:"",status:"Ativa",createdAt:"2026-12-28"};
const customer={id:"CLI-FIXTURE",name:"PREFEITURA MUNICIPAL DE EXEMPLO COM NOME MUITO LONGO",doc:"",contact:"",phone:"17000000000",address:"Rua de Exemplo, 189 – Centro, Município/SP",units:1,status:"Ativo",personType:"PJ",organizationType:"Prefeitura"};
const order={id:"#OS-FIXTURE-1",client:customer.name,customerId:customer.id,unit:"UNIDADE CENTRAL DE ATENDIMENTO",service:"MANUTENÇÃO CORRETIVA",serviceType:"Manutenção corretiva",tech:"TÉCNICO DE TESTE COM NOME LONGO",date:"2027-01-05",time:"13:00",address:customer.address,whatsappPhone:customer.phone,status:"Agendada",tone:"blue",avatar:"PF",total:0,estimatedDurationMinutes:120,catalogItems:[],priority:"Normal"};
const syntheticService={id:"SER-FIXTURE-LONG",name:"RETIRADA E INSTALAÇÃO DE AR-CONDICIONADO (DESCRIÇÃO COMPLETA DE EXEMPLO)",category:"Instalação",status:"Ativo",value:750,kind:"Serviço",description:"Serviço fictício para verificar legibilidade"};
const auth={authenticated:true,username:"layout-fixture-user",displayName:"Operador de teste",role:"Administrador",permissions:["*"],companyId:company.id,companySlug:"layout-fixture",entitledModules:["Ordens de serviço","Agenda","Clientes"]};
const browser=await chromium.launch({headless:true});
await mkdir("/tmp/proar-layout-fixtures",{recursive:true});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:"block",locale:"pt-BR"});
 let unexpectedMutations=[];
 await context.addInitScript(({company})=>{
  localStorage.setItem("proar-v4-companies",JSON.stringify([company]));
  localStorage.setItem("proar-v4-active-company",company.id);
  localStorage.setItem("proar-system-theme","dark");
 },{company});
 await context.route("**/*",async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==base)return route.abort();
  if(!url.pathname.startsWith("/api/"))return route.continue();
  if(req.method()!=="GET"){
   unexpectedMutations.push(url.pathname);
   return route.fulfill({status:403,json:{error:"Operações persistentes desativadas no teste visual"}});
  }
  if(url.pathname==="/api/auth")return route.fulfill({json:auth});
  if(url.pathname==="/api/state")return route.fulfill({json:{state:{_revision:1,customers:[customer],serviceOrders:[order],moduleRecords:{"Serviços":[syntheticService],"Funcionários":[{id:"FUN-FIXTURE",name:order.tech,employeeRole:"Técnico de Campo",status:"Ativo"}]}}}});
  if(url.pathname==="/api/trial/company")return route.fulfill({json:{company:{id:company.id,legal_name:company.legalName,trade_name:company.tradeName,city:company.city,state:company.state,status:"active"}}});
  if(url.pathname==="/api/catalog/default-services")return route.fulfill({json:{services:[]}});
  return route.fulfill({status:200,json:{}});
 });
 const page=await context.newPage();
 const errors=[];
 page.on("pageerror",error=>errors.push(String(error)));
 page.on("requestfailed",request=>{if(request.url().startsWith(base))errors.push(request.method()+" "+new URL(request.url()).pathname+" "+request.failure()?.errorText);});
 const dialog=page.getByRole("dialog",{name:"Ordem "+order.id});
 await page.goto(base+"/?tab=os");
 try{
  const open=page.getByRole("button",{name:new RegExp("^Abrir "+order.id+" de ")});
  // The compact app defaults to Agenda on initial authentication. Open OS via its actual mobile navigation.
  const mobileNav=page.getByRole("navigation",{name:"Navegação rápida"});
  await mobileNav.getByRole("button",{name:"OS",exact:true}).waitFor({state:"visible",timeout:15000});
  await mobileNav.getByRole("button",{name:"OS",exact:true}).click();
  await open.waitFor({state:"visible",timeout:30000});
  await open.click();
  await dialog.waitFor({state:"visible",timeout:15000});
 }catch(error){
  console.error("OS_FIXTURE_BOOT",await page.title(),(await page.locator("body").innerText()).slice(0,3000),errors);
  await page.screenshot({path:"/tmp/proar-layout-fixtures/os-fixture-boot-failure.png"});
  throw error;
 }
 await dialog.getByRole("heading",{name:customer.name,exact:true}).waitFor();
 const colors=await dialog.locator(".os-mobile-save-slot .os-status").getAttribute("data-os-accent");
 assert.equal(colors,"emerald");
 for(const width of [320,360,390,430,560,700]){
  await page.setViewportSize({width,height:844});
  const bounds=await dialog.evaluate(el=>{
   const rect=selector=>el.querySelector(selector).getBoundingClientRect().toJSON();
   const b=el.querySelector(".os-detail-scroll"),head=rect(".order-detail-head"),body=rect(".os-detail-scroll"),foot=rect(".os-mobile-save-slot"),name=rect(".order-detail-identity h2");
   return {head,body,foot,name,viewport:innerWidth,horizontalOverflow:b.scrollWidth-b.clientWidth,modalOverflow:el.scrollWidth-el.clientWidth,bodyScrollable:b.scrollHeight>b.clientHeight,tabRows:getComputedStyle(el.querySelector(".os-context-tabs")).display,saveVisible:getComputedStyle(el.querySelector(".os-workspace-header")).display};
  });
  assert.ok(bounds.head.height<155, width+" cabeçalho alto "+JSON.stringify(bounds.head));
  assert.ok(bounds.head.bottom<=bounds.body.top+1 && bounds.body.bottom<=bounds.foot.top+1,width+" sobreposição cabeçalho/rodapé");
  assert.ok(bounds.foot.bottom<=845&&bounds.bodyScrollable,width+" rolagem/rodapé");
  assert.ok(bounds.horizontalOverflow<=2&&bounds.modalOverflow<=2,width+" rolagem lateral "+JSON.stringify(bounds));
  assert.ok(bounds.name.width>=width-40,width+" nome sem largura integral "+JSON.stringify(bounds));
  assert.equal(bounds.tabRows,"none");assert.equal(bounds.saveVisible,"none");
  assert.equal(await dialog.locator(".os-context-compact select option").count(),7);
  const area=dialog.getByRole("combobox",{name:"Área da ordem de serviço"});
  await area.selectOption("Execução");
  await dialog.locator(".os-complementary[data-area=\"Execução\"]").waitFor();
  await area.selectOption("Ordem");
  await dialog.locator(".os-workspace:not(.os-body-hidden)").waitFor({state:"visible"});
  await dialog.getByRole("button",{name:"Resumo",exact:true}).click();
  const type=dialog.getByRole("combobox",{name:"Tipo",exact:true});
  await type.waitFor({state:"visible",timeout:10000}).catch(async error=>{console.error("OS_TYPE_FAILURE",width,(await dialog.innerText()).slice(0,2500));await page.screenshot({path:"/tmp/proar-layout-fixtures/os-type-failure.png"});throw error;});
  assert.ok(await type.isVisible(),width+" campo Tipo inacessível");
  assert.ok((await type.boundingBox()).width>=width-60,width+" campo Tipo cortado");
  const addr=dialog.getByLabel("Endereço do atendimento",{exact:true});
  assert.equal(await addr.inputValue(),customer.address);
  await dialog.locator(".os-close-check").scrollIntoViewIfNeeded();
  assert.ok(await dialog.locator(".os-mobile-save-slot").isVisible(),width+" salvar sumiu na rolagem");
  assert.ok(await dialog.locator(".os-close-list button.pending").first().isVisible(),width+" pendências ocultas");
  if(width===390){
   await page.screenshot({path:"/tmp/proar-layout-fixtures/os-mobile-checklist.png"});
   await dialog.locator(".os-conferred-checks summary").click();
   assert.ok(await dialog.locator(".os-conferred-checks button.ok").first().isVisible());
   await dialog.locator(".os-conferred-checks summary").click();
   await dialog.locator(".os-detail-scroll").evaluate(el=>el.scrollTop=0);
   await page.screenshot({path:"/tmp/proar-layout-fixtures/os-mobile-header.png"});
  }
  await dialog.locator(".os-detail-scroll").evaluate(el=>el.scrollTop=0);
  console.log("OS_RESPONSIVE_PASS="+width+"px header="+Math.round(bounds.head.height)+"px");
 }
 await page.setViewportSize({width:1366,height:900});
 assert.ok(await dialog.locator(".os-context-tabs").isVisible());
 assert.equal(await dialog.locator(".os-context-compact").isVisible(),false);
 assert.equal(await dialog.locator(".os-mobile-save-slot").isVisible(),false);
 assert.ok(await dialog.locator(".os-workspace-header").isVisible());
 assert.ok(!unexpectedMutations.includes("/api/state"),"Fixture requested unexpected state mutation");
 console.log("OS_DESKTOP_LAYOUT_PASS=1366px");
 await dialog.getByRole("button",{name:"Resumo",exact:true}).click();
 const detailDate=dialog.getByLabel("Data",{exact:true}),detailTime=dialog.getByLabel("Hora",{exact:true});
 assert.equal(await detailDate.inputValue(),"05/01/2027");
 assert.equal(await detailTime.inputValue(),"13:00");
 await detailDate.fill("31/02/2027");
 assert.equal(await detailDate.getAttribute("aria-invalid"),"true");
 assert.ok(await dialog.locator(".os-workspace-header").getByRole("button",{name:/Salvar/}).isDisabled());
 await detailDate.fill("05/01/2027");
 assert.notEqual(await detailDate.getAttribute("aria-invalid"),"true");
 await dialog.getByRole("button",{name:"Financeiro",exact:true}).click();
 for(const selector of [".os-finance-grid .highlight small",".os-finance-grid .highlight b"]){
   const contrast=await dialog.locator(selector).first().evaluate(el=>{
     const rgb=s=>s.match(/[\d.]+/g).slice(0,3).map(Number);
     const l=s=>rgb(s).map(v=>v/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
     const a=l(getComputedStyle(el).color),b=l(getComputedStyle(el.closest(".highlight")).backgroundColor);
     return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
   });assert.ok(contrast>=4.5,selector+" contraste "+contrast);
 }
 await dialog.getByRole("button",{name:"Resumo",exact:true}).click();
 console.log("AUDIT_OS_DETAIL_SCHEDULE_CONTRAST_PASS");

 // The date was edited intentionally; the workspace may require confirmation before leaving.
 // Discard the synthetic draft only, never accept unrelated prompts.
 const dismissEditedOrder=async prompt=>{
   assert.equal(prompt.type(),"confirm");
   assert.match(prompt.message(),/alterações não salvas nesta Ordem de Serviço/i);
   await prompt.accept();
 };
 page.on("dialog",dismissEditedOrder);
 try{
   await dialog.getByRole("button",{name:"Fechar",exact:true}).click();
   await dialog.waitFor({state:"hidden"});
 }finally{page.off("dialog",dismissEditedOrder);}
 assert.ok(!unexpectedMutations.includes("/api/state"),"Editar e descartar não pode persistir alterações");
 await page.getByRole("button",{name:"Nova ordem de serviço",exact:true}).waitFor({state:"visible"});
 await page.getByRole("button",{name:"Nova ordem de serviço",exact:true}).click();
 const create=page.getByRole("dialog",{name:"Cadastrar nova ordem de serviço"});
 const dateField=create.locator("#os-create-date");
 const timeField=create.locator("#os-create-time");
 await dateField.waitFor({state:"visible"});
 await dateField.fill("31/02/2027");
 assert.equal(await dateField.getAttribute("aria-invalid"),"true");
 await dateField.fill("29022028");
 assert.equal(await dateField.inputValue(),"29/02/2028");
 assert.equal(await dateField.getAttribute("aria-invalid"),null);
 await timeField.fill("24:00");assert.equal(await timeField.getAttribute("aria-invalid"),"true");
 await timeField.fill("1730");assert.equal(await timeField.inputValue(),"17:30");
 assert.equal(await timeField.getAttribute("aria-invalid"),null);
 console.log("AUDIT_OS_SCHEDULE_FORMAT_PASS");
 for(const width of [320,360,390]){
  await page.setViewportSize({width,height:844});
  const tabs=create.locator(".os-create-tabs button");
  const geometry=await tabs.evaluateAll(nodes=>nodes.map(node=>{const box=node.getBoundingClientRect(),label=node.querySelector(".os-tab-full");return {height:box.height,right:box.right,left:box.left,font:parseFloat(getComputedStyle(label).fontSize)};}));
  assert.ok(geometry.length===5&&geometry.every(g=>g.height>=44&&g.font>=11&&g.left>=0&&g.right<=width+1),"Etapas da Nova OS devem permanecer legíveis: "+width);
  const quickCreate=create.locator(".inline-create-link").first();
  if(await quickCreate.isVisible())assert.ok(await quickCreate.evaluate(node=>node.getBoundingClientRect().height>=44&&parseFloat(getComputedStyle(node).fontSize)>=12));
 }
 await page.setViewportSize({width:1366,height:900});
 console.log("AUDIT_OS_CREATE_MOBILE_READABILITY_PASS");

 await create.getByRole("button",{name:"Serviços e produtos",exact:true}).click();
 await create.getByRole("button",{name:"Selecionar serviços",exact:true}).click();
 const picker=page.getByRole("dialog",{name:"Selecionar serviços"});
 await picker.getByText(syntheticService.name,{exact:true}).waitFor();
 for(const width of [360,700,1366]){
  await page.setViewportSize({width,height:844});
  const geometry=await picker.getByText(syntheticService.name,{exact:true}).evaluate(el=>{
   const item=el.closest("label"),name=el.getBoundingClientRect(),card=item.getBoundingClientRect(),price=item.querySelector(".os-picker-price")?.getBoundingClientRect(),check=item.querySelector("input").getBoundingClientRect();
   return {nameWidth:name.width,nameHeight:name.height,cardWidth:card.width,cardHeight:card.height,priceVisible:!!price&&price.width>45&&price.bottom<=card.bottom+2&&price.right<=card.right+2,contained:name.left>=card.left&&name.right<=card.right+2&&name.bottom<=card.bottom+2,checkbox:check.width, font:parseFloat(getComputedStyle(el).fontSize)};
  });
  assert.ok(geometry.nameWidth>=140&&geometry.nameWidth>=geometry.cardWidth*.55&&geometry.nameHeight<geometry.cardHeight&&geometry.contained&&geometry.priceVisible&&geometry.font>=12&&geometry.checkbox>=16,width+" catálogo legível "+JSON.stringify(geometry));
  console.log("OS_SERVICE_PICKER_PASS="+width+"px");
 }
 await picker.getByRole("button",{name:"Cancelar",exact:true}).click();
 // Editing dates generates a local draft; the footer intentionally becomes Fechar.
 await create.getByText("Rascunho neste aparelho • OS ainda não confirmada",{exact:true}).waitFor();
 assert.equal((await create.locator("button.os-create-cancel").innerText()).trim(),"Fechar");
 await create.locator("button.os-create-cancel").click();
 await create.waitFor({state:"hidden"});
 await page.getByRole("button",{name:"Nova ordem de serviço",exact:true}).click();
 await page.getByRole("button",{name:"Continuar rascunho",exact:true}).click();
 await dateField.waitFor({state:"visible"});
 assert.equal(await dateField.inputValue(),"29/02/2028");
 assert.equal(await timeField.inputValue(),"17:30");
 assert.equal((await create.locator("button.os-create-cancel").innerText()).trim(),"Fechar");
 await create.locator("button.os-create-cancel").click();
 await create.waitFor({state:"hidden"});
 assert.ok(!unexpectedMutations.includes("/api/state"),"Editar ou recuperar rascunho não pode gravar uma OS");
 console.log("AUDIT_OS_SCHEDULE_DRAFT_PASS");
 await context.close();
}finally{await browser.close();}
