// Real compiled app; synthetic data only. All calls outside localhost and all writes blocked.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import {preparePrivatePlanActivationReview} from "../lib/private-maintenance-activation.ts";
import {preparePrivatePlanLifecycleReview} from "../lib/private-maintenance-lifecycle.ts";
import {preparePrivatePlanGeneration} from "../lib/private-maintenance-generation.ts";
const base="http://127.0.0.1:3107";
const company={id:"audit-fixture",legalName:"Empresa fictícia",tradeName:"Auditoria fictícia",cnpj:"12345678000190",city:"Exemplo",state:"SP",phone:"1721222806",email:"",address:"",logo:"/proar-logo.png",status:"Ativa",createdAt:"2026-12-28"};
const customer={id:"CLI-FISCAL",name:"CLIENTE FICTÍCIO",doc:"12.345.678/0001-90",address:"Rua de Teste, 12",status:"Ativo",personType:"PJ"};
const opaqueCustomerId="CLI-OS-8a272f4a-e121-4d20-af42-f31bb58714bb";
const unlinkedId="e035f924-7758-4c3b-a21a-337a60784493";
const activityCustomer={id:opaqueCustomerId,name:"CLIENTE DA AUDITORIA",status:"Ativo"};
const auditRows=[{id:"AUD-FIXTURE",module:"Clientes",recordId:opaqueCustomerId,action:"Cliente atualizado",reason:`Registro vinculado ${opaqueCustomerId}; revisão ${unlinkedId}`,user:"audit-fixture-user",createdAt:"2026-12-28T12:00:00Z",changes:{customerId:{before:unlinkedId,after:opaqueCustomerId},date:{before:"2026-12-27",after:"2026-12-28"},phone:{before:"",after:"1721222806"}}}];
const orders=[
 {id:"#OS-FISCAL-PENDENTE",client:customer.name,customerId:customer.id,service:"SERVIÇO FICTÍCIO",tech:"TÉCNICO FICTÍCIO",date:"2026-12-28",time:"13:00",status:"Concluída",total:0,catalogItems:[{id:"SRV-FICTICIO",name:"SERVIÇO FICTÍCIO",kind:"Serviço"}]},
 {id:"#OS-FISCAL-CONFIRMADA",sourceBudgetId:"ORC-CONVERTIDO",client:customer.name,customerId:customer.id,service:"MANUTENÇÃO FICTÍCIA",tech:"TÉCNICO FICTÍCIO",date:"2026-12-28",time:"13:00",status:"Concluída",total:200,catalogItems:[]},
 {id:"#OS-RESERVA-FICTICIA",client:customer.name,customerId:customer.id,service:"RESERVA FICTÍCIA",tech:"TÉCNICO FICTÍCIO",date:"2027-01-12",time:"10:00",status:"Agendada",total:0,catalogItems:[{id:"PROD-FICTICIO",name:"COBRE FICTÍCIO",kind:"Produto",quantity:4}]}
];
orders.push({id:"#OS-ATRASADA-REVISAR",client:customer.name,customerId:customer.id,service:"Serviço antigo fictício",tech:"TÉCNICO FICTÍCIO",address:"Rua de Teste, 12",date:"2026-01-01",time:"09:00",status:"Agendada"},{id:"#OS-ATRASADA-CHECKIN",client:customer.name,customerId:customer.id,service:"Execução a conferir",tech:"TÉCNICO FICTÍCIO",address:"Rua de Teste, 12",date:"2026-01-02",time:"09:00",checkInAt:"2026-01-02T12:00:00Z",status:"Em andamento"});
const modules={"Produtos":[{id:"PROD-FICTICIO",name:"COBRE FICTÍCIO",kind:"Produto",status:"Ativo",stockCurrent:12.5,stockMin:3,unitOfMeasure:"M",value:95,cost:60,costTaxPercent:10,costMarginPercent:20,costCardFeePercent:5,costExpensePercent:5}],"Livro de estoque":[{id:"MOV-FICTICIO",productId:"PROD-FICTICIO",kind:"Entrada",quantity:12.5,createdAt:"2026-12-28T12:00:00Z",destinationType:"Estoque central"}],"Orçamentos":[{id:"ORC-FICTICIO",name:"Proposta fictícia",client:customer.name,customerId:customer.id,status:"Em elaboração",date:"2026-12-28",value:200,purchaseItems:[]},{id:"ORC-CONVERTIDO",name:"Proposta convertida",client:customer.name,customerId:customer.id,status:"Convertido em OS",value:200,purchaseItems:[]},{id:"ORC-VENCIDO",name:"Proposta vencida",client:customer.name,customerId:customer.id,status:"Enviado",endDate:"2020-01-01",value:200,purchaseItems:[]},{id:"ORC-MARGEM",name:"Proposta com margem pendente",client:customer.name,customerId:customer.id,status:"Enviado",approvalRequired:true,approvalStatus:"Pendente",value:95,purchaseItems:[{id:"PROD-FICTICIO",productId:"PROD-FICTICIO",description:"Cobre",quantity:1,unitValue:95,kind:"Produto"}]}],"Financeiro":[{id:"FIN-FICTICIO",name:"Conta a receber fictícia",serviceOrderId:orders[0].id,transactionType:"Receber",client:customer.name,status:"Em aberto",date:"2026-08-01",value:1349.97},{id:"FIN-PAGAR-FICTICIO",name:"Conta a pagar fictícia",transactionType:"Pagar",status:"Em aberto",value:2453.50,date:"2026-08-01"}],"Serviços":[{id:"SRV-FICTICIO",name:"SERVIÇO FICTÍCIO",kind:"Serviço",status:"Ativo",value:1349.97}],"Funcionários":[{id:"FUN-FICTICIO",name:"TÉCNICO FICTÍCIO",employeeRole:"Técnico de Campo",status:"Em férias"}]};
const config={company:{municipalRegistration:"123",stateRegistration:"123",environment:"Homologação"},nfse:{municipalityCode:"3509502",serviceCode:"01.01"},certificate:{status:"Válido",daysToExpiry:100}};
const auth={authenticated:true,username:"audit-fixture-user",displayName:"Operador fictício",role:"Administrador",permissions:["*"],companyId:company.id,companySlug:"audit-fixture",entitledModules:["Fiscal","Ordens de serviço","Agenda","Clientes","Base Técnica","PMOC e conformidade","Relatórios","Funcionários","Obras","Configurações","Diagnósticos","Licitações","Central de pendências","Painel inicial","Vendas","Atividades","Financeiro","Orçamentos","Estoque","Produtos","Serviços","Compras"]};
const browser=await chromium.launch({headless:true});
await mkdir("/tmp/proar-layout-fixtures",{recursive:true});
try{
 const context=await browser.newContext({viewport:{width:1366,height:900},locale:"en-US",serviceWorkers:"block"});
 await context.addInitScript(company=>{localStorage.setItem("proar-v4-companies",JSON.stringify([company]));localStorage.setItem("proar-v4-active-company",company.id);localStorage.setItem("proar-system-theme","dark");},company);
 let mutations=[],optionFixtureReady=false,optionFixtureRevision=0,optionFixtureState="not-released",optionFixtureDecision=null,sourceFixtureRevision=1;const sourceFixtureWrites=[];const costFixtureWrites=[];const annualFixtureWrites=[];const annualReviewWrites=[];const annualGenerationWrites=[];const annualLifecycleWrites=[];
 await context.route("**/*",async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==base)return route.abort();
  if(!url.pathname.startsWith("/api/"))return route.continue();
  const fixtureOffer=()=>({ready:optionFixtureReady,version:"multi-v1-"+"1".repeat(64),releaseRevision:optionFixtureRevision,releaseState:optionFixtureState,responseRecorded:Boolean(optionFixtureDecision),options:[{label:"Bom",total:100,status:"ready",reason:null},{label:"Melhor",total:150,status:optionFixtureReady?"ready":"unknown-cost",reason:optionFixtureReady?null:"Há itens sem custo e margem comprovados."}]});
  const optionToken="a".repeat(32),publicOffer=()=>({companyName:"Empresa fictícia",client:"CLIENTE FICTÍCIO",reference:"Proposta fictícia",validUntil:"2099-12-31",paymentMethod:"PIX",notes:"Condições fictícias",version:fixtureOffer().version,releaseRevision:optionFixtureRevision,options:[{tier:"bom",label:"Bom",total:100,discount:0,surcharge:0,otherCharges:0,items:[{description:"Serviço básico",quantity:1,unitValue:100,total:100}]},{tier:"melhor",label:"Melhor",total:150,discount:0,surcharge:0,otherCharges:0,items:[{description:"Serviço ampliado",quantity:1,unitValue:150,total:150}]}],decision:optionFixtureDecision});
  if(url.pathname==="/api/budget-link"&&url.searchParams.get("optionToken")===optionToken&&req.method()==="GET")return route.fulfill(optionFixtureState==="released"?{json:{offer:publicOffer()}}:{status:409,json:{error:"Proposta indisponível"}});
  if(url.pathname==="/api/budget-link"&&req.method()==="POST"){
   const body=req.postDataJSON();
   if(body?.optionToken===optionToken&&body.confirmed===true&&body.version===fixtureOffer().version&&body.releaseRevision===optionFixtureRevision&&body.decision==="Aprovado"&&body.selectedTier==="melhor"&&optionFixtureState==="released"&&!optionFixtureDecision){
    assert.equal(Object.hasOwn(body,"total"),false);
    optionFixtureDecision={decision:"Aprovado",name:body.name,at:"2027-01-01T12:00:00Z",selectedTier:"melhor",label:"Melhor",total:150};
    return route.fulfill({json:{saved:true,offer:publicOffer()}});
   }
  }
  if(url.pathname==="/api/budget-link"&&req.method()==="PUT"){
   const link=req.postDataJSON()?.optionsLink;
   if(link?.budgetId==="ORC-OPCOES-FIXTURE"&&link.confirmed===true&&link.version===fixtureOffer().version&&link.releaseRevision===optionFixtureRevision&&optionFixtureState==="released")return route.fulfill({json:{saved:true,token:optionToken,version:fixtureOffer().version,releaseRevision:optionFixtureRevision,decision:optionFixtureDecision,responseRevision:optionFixtureDecision?2:1}});
   const imported=req.postDataJSON()?.optionsImport;
   if(imported?.budgetId==="ORC-OPCOES-FIXTURE"&&imported.confirmed===true&&imported.version===fixtureOffer().version&&imported.releaseRevision===optionFixtureRevision&&imported.responseRevision===2&&optionFixtureDecision?.decision==="Aprovado"&&optionFixtureState==="released")return route.fulfill({json:{saved:true,imported:true,budgetId:imported.budgetId}});

   const command=req.postDataJSON()?.optionsRelease;
   if(command?.budgetId==="ORC-OPCOES-FIXTURE"&&optionFixtureDecision)return route.fulfill({status:409,json:{error:"Esta proposta já recebeu resposta. Preserve o histórico."}});
   if(command?.budgetId==="ORC-OPCOES-FIXTURE"&&command.confirmed===true&&command.version===fixtureOffer().version&&command.revision===optionFixtureRevision&&optionFixtureReady&&!optionFixtureDecision&&["release","revoke"].includes(command.action)){
    optionFixtureRevision++;optionFixtureState=command.action==="release"?"released":"revoked";
    return route.fulfill({json:fixtureOffer()});
   }
  }
  if(url.pathname==="/api/operations"&&req.method()==="POST"){
   const command=req.postDataJSON();
   if(command.action==="private-plan-lifecycle-review"){
    const review=preparePrivatePlanLifecycleReview({_companyId:company.id,_revision:sourceFixtureRevision,serviceOrders:orders,moduleRecords:modules},command.data,auth.username,new Date().toISOString(),command.idempotencyKey);
    assert.equal(review.snapshot.titles.length,12);assert.equal(review.snapshot.visits.length,2);assert.equal(review.snapshot.openCents,120000);
    annualLifecycleWrites.push(command);modules["Revisões de vigência de manutenção"]=[review];sourceFixtureRevision++;
    return route.fulfill({json:{saved:true,state:{_revision:sourceFixtureRevision,customers:[customer,activityCustomer],serviceOrders:orders,moduleRecords:modules}}});
   }
   if(command.action==="private-plan-generate"){
    const planned=preparePrivatePlanGeneration({_companyId:company.id,_revision:sourceFixtureRevision,customers:[customer,activityCustomer],serviceOrders:orders,moduleRecords:modules},command.data,auth.username,new Date().toISOString(),command.idempotencyKey);
    assert.equal(planned.titles.length,12);assert.equal(planned.visits.length,2);
    assert.ok(planned.titles.every(t=>t.status==="Em aberto"&&t.settledValue===0));assert.ok(planned.visits.every(v=>v.status==="Rascunho"&&!v.date&&!v.time&&!v.tech));
    annualGenerationWrites.push(command);modules.Financeiro.push(...planned.titles);orders.push(...planned.visits);modules["Ativações de manutenção"]=[planned.activation];sourceFixtureRevision++;
    return route.fulfill({json:{saved:true,state:{_revision:sourceFixtureRevision,customers:[customer,activityCustomer],serviceOrders:orders,moduleRecords:modules}}});
   }
   if(command.action==="private-plan-review"){
    const saved=modules["Planos privados de manutenção"][0];
    assert.equal(command.data.companyId,company.id);assert.equal(command.data.stateRevision,sourceFixtureRevision);assert.equal(command.data.draftId,saved.id);assert.equal(command.data.draftVersion,1);assert.equal(command.data.totalCents,120000);assert.equal(command.data.evidence,"Contrato assinado conferido");assert.equal(command.data.confirmed,true);
    annualReviewWrites.push(command);modules["Revisões de ativação de manutenção"]=[preparePrivatePlanActivationReview({_companyId:company.id,_revision:sourceFixtureRevision,customers:[customer,activityCustomer],serviceOrders:orders,moduleRecords:modules},command.data,auth.username,new Date().toISOString(),command.idempotencyKey)];
    sourceFixtureRevision++;
    return route.fulfill({json:{saved:true,state:{_revision:sourceFixtureRevision,customers:[customer,activityCustomer],serviceOrders:orders,moduleRecords:modules}}});
   }
   if(command.action==="private-plan-draft"){
    assert.equal(command.data.companyId,company.id);assert.equal(command.data.stateRevision,sourceFixtureRevision);assert.equal(command.data.confirmed,true);assert.equal(command.data.expectedPreviousId,null);assert.equal(command.data.draft.contractId,"MAN-FICTICIO");assert.equal(command.data.draft.customerId,customer.id);assert.equal(command.data.draft.monthlyCents,10000);
    annualFixtureWrites.push(command);
    modules["Planos privados de manutenção"]=[{id:"MAN-DRAFT-"+command.idempotencyKey,operationId:command.idempotencyKey,contractId:"MAN-FICTICIO",customerId:customer.id,customerName:customer.name,status:"Rascunho",version:1,supersedes:null,draft:command.data.draft,reason:command.data.reason,recordedBy:auth.username}];
    sourceFixtureRevision++;
    return route.fulfill({json:{saved:true,state:{_revision:sourceFixtureRevision,customers:[customer,activityCustomer],serviceOrders:orders,moduleRecords:modules}}});
   }
   if(command.action==="crm-acquisition-cost"){
    assert.equal(command.data.companyId,company.id);assert.equal(command.data.stateRevision,sourceFixtureRevision);assert.equal(command.data.period,"2026-12");assert.equal(command.data.source,"Instagram");assert.equal(command.data.amountCents,12500);assert.equal(command.data.expectedPreviousId,null);assert.equal(command.data.confirmed,true);
    const row={id:"CAC-"+command.idempotencyKey,version:1,period:command.data.period,source:command.data.source,amountCents:command.data.amountCents,evidence:command.data.evidence,reference:command.data.reference,reason:command.data.reason,supersedes:null,recordedBy:auth.username,recordedAt:"2027-01-01T12:00:00Z",operationId:command.idempotencyKey};
    costFixtureWrites.push(command);modules["Custos gerenciais de aquisição"]=[row];sourceFixtureRevision++;
    return route.fulfill({json:{saved:true,state:{_revision:sourceFixtureRevision,customers:[customer,activityCustomer],serviceOrders:orders,moduleRecords:modules}}});
   }
   if(command.action==="crm-source-review"&&command.recordId==="ORC-ORIGEM-FIXTURE"){
    const i=modules.Orçamentos.findIndex(q=>q.id===command.recordId);
    assert.ok(i>=0);assert.equal(command.data.companyId,company.id);assert.equal(command.data.stateRevision,sourceFixtureRevision);assert.equal(command.data.customerId,customer.id);assert.equal(command.data.source,"Instagram");assert.equal(command.data.evidence,"Declaração do cliente");assert.equal(command.data.confirmed,true);
    sourceFixtureWrites.push(command);modules.Orçamentos[i]={...modules.Orçamentos[i],crmAcquisitionSource:command.data.source,crmAcquisitionReview:{version:1,source:command.data.source,operationId:command.idempotencyKey}};
    sourceFixtureRevision++;return route.fulfill({json:{saved:true,state:{_revision:sourceFixtureRevision,customers:[customer,activityCustomer],serviceOrders:orders,moduleRecords:modules}}});
   }
  }
  if(req.method()!=="GET"){mutations.push(url.pathname);return route.fulfill({status:403,json:{error:"Fixture: persistência desativada"}});}
  if(url.pathname==="/api/auth")return route.fulfill({json:auth});
  if(url.pathname==="/api/budget-link"&&url.searchParams.get("optionsPreview")==="ORC-OPCOES-FIXTURE")return route.fulfill({json:fixtureOffer()});

  if(url.pathname==="/api/state"&&url.searchParams.get("include")==="audit"){await new Promise(resolve=>setTimeout(resolve,1200));return route.fulfill({json:{state:{moduleRecords:{"Auditoria operacional":auditRows}}}});}
  if(url.pathname==="/api/state")return route.fulfill({json:{state:{_revision:sourceFixtureRevision,customers:[customer,activityCustomer],serviceOrders:orders,moduleRecords:modules}}});
  if(url.pathname==="/api/trial/company")return route.fulfill({json:{company:{id:company.id,legal_name:company.legalName,trade_name:company.tradeName,cnpj:company.cnpj,phone:company.phone,logo_path:company.logo,city:company.city,state:company.state,status:"active"}}});
  if(url.pathname==="/api/fiscal-config")return route.fulfill({json:config});
  if(url.pathname==="/api/work-projects"&&url.searchParams.get("summary")==="1")return route.fulfill({json:{projectCount:1}});
  if(url.pathname==="/api/work-projects")return route.fulfill({json:{state:{revision:1,projects:[{id:"reserva-imperial",name:"Obra fictícia",blocks:[{block:"A",houses:1}],commonAreas:[],createdAt:"2026-12-28"}]}}});
  if(url.pathname==="/api/public-work-map")return route.fulfill({json:{map:{revision:1,houses:[{id:"A-01",block:"A",lot:1,kind:"house",status:"INÍCIO DE OBRA",history:[]}]}}});
  if(url.pathname==="/api/technical-base")return route.fulfill({json:{success:true,data:[{id:"MANUAL-FIXTURE",category:"manual",title:"MANUAL FICTÍCIO HOMOLOGADO",notes:"Material sintético para teste."}]}});
  return route.fulfill({json:{}});
 });
 const page=await context.newPage();
 page.on("dialog",d=>d.accept());
 page.on("pageerror",error=>console.error("AUDIT_SECONDARY_PAGE_ERROR",error.stack||error.message));
 async function navigate(name){
  const nav=page.getByRole("navigation",{name:"Módulos do ProAR completo"});
  const button=nav.getByRole("button",{name,exact:true});
  // During hydration the navigation briefly shows only favorites. Allow the
  // requested button to mount before attempting to expand the menu.
  try{await button.waitFor({state:"visible",timeout:4500});}
  catch{
   const more=nav.getByRole("button",{name:/Expandir módulos|Todos os módulos|Mostrar módulos/});
   if(await more.count()===1&&await more.isVisible())await more.click();
  }
  await button.waitFor({state:"visible",timeout:15000});await button.click();
 }
 async function readable(selector){
  const target=page.locator(selector).first();await target.waitFor({state:"visible"});
  const ratio=await target.evaluate(el=>{
   const canvas=document.createElement("canvas");canvas.width=canvas.height=1;const ctx=canvas.getContext("2d");
   const rgba=color=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);return Array.from(ctx.getImageData(0,0,1,1).data);};
   let node=el,bg=null;
   while(node){const c=rgba(getComputedStyle(node).backgroundColor);if(c[3]>240){bg=c;break;}node=node.parentElement;}
   const fg=rgba(getComputedStyle(el).color);
   const lum=c=>c.slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);
   if(!bg)return 0;return (Math.max(lum(fg),lum(bg))+.05)/(Math.min(lum(fg),lum(bg))+.05);
  });
  assert.ok(ratio>=4.5,selector+" contraste "+ratio);
 }
 try{
  await page.goto(base+"/?tab=fiscal");
  await page.getByRole("heading",{name:"Central Fiscal",exact:true}).waitFor({timeout:15000});
  const centralLink=page.getByRole("navigation",{name:"Módulos do ProAR completo"}).getByRole("link",{name:"Atendimento",exact:true});
  await centralLink.waitFor({state:"visible"});
  assert.equal(await centralLink.getAttribute("href"),"/atendimento");
  console.log("AUDIT_NAV_ATTENDANCE_PASS");

  await page.getByRole("button",{name:"NFS-e",exact:true}).click();
  const pending=page.getByRole("row").filter({hasText:orders[0].id});
  await pending.getByText("Valor a conferir",{exact:true}).waitFor();
  assert.match(await pending.innerText(),/1\.349,97.*referência, não valor fiscal/s);
  const confirmed=page.getByRole("row").filter({hasText:orders[1].id});
  assert.match(await confirmed.innerText(),/R\$\s*200,00/);
  await pending.getByRole("button",{name:/Validar NFS-e/}).click();
  await page.getByText("Corrija as pendências antes de solicitar a emissão.",{exact:false}).waitFor();
  assert.ok(await page.getByText(/Valor registrado na OS não confirmado/).last().isVisible());
  await readable(".fiscal-amount-review");
  console.log("AUDIT_FISCAL_AMOUNT_PASS");
  await navigate("Base Técnica");
  await page.getByRole("heading",{name:"MANUAL FICTÍCIO HOMOLOGADO"}).waitFor();
  await readable(".technical-assistant-card h3");
  await readable(".technical-assistant-card p");
  console.log("AUDIT_TECHNICAL_LIBRARY_PASS");
  await navigate("PMOC e conformidade");
  await page.getByRole("button",{name:"Habilitação",exact:true}).click();
  await page.getByText("Nenhum documento cadastrado. Confira a habilitação antes de concluir.").waitFor();
  await readable(".pmoc-document-status");
  await page.getByRole("button",{name:"Refrigerantes",exact:true}).click();
  await page.getByText("Nenhum lote de refrigerante cadastrado.").waitFor();
  console.log("AUDIT_PMOC_EMPTY_PASS");
  await navigate("Relatórios");
  await readable(".report-card-head>b");
  const workCard=page.locator(".report-card").filter({has:page.getByRole("heading",{name:"Obras",exact:true})});
  await workCard.getByText("Quantidade de obras cadastradas, sem filtros deste relatório.",{exact:false}).waitFor();
  assert.equal(await workCard.locator(".report-card-head>b").innerText(),"1");
  const reportStart=page.getByLabel("Data inicial",{exact:true});
  await reportStart.fill("28/12/2026");
  assert.equal(await reportStart.inputValue(),"28/12/2026");
  await page.getByLabel("Data final",{exact:true}).fill("27/12/2026");
  await page.getByRole("alert").filter({hasText:/data inicial não pode ser posterior/}).waitFor();
  assert.equal(await page.getByRole("button",{name:"Exportar resumo",exact:true}).isDisabled(),true);
  await page.getByLabel("Data final",{exact:true}).fill("");
  await reportStart.fill("");
  const reportSearch=page.locator(".report-filter-bar .customer-search-control");
  const searchGap=await reportSearch.evaluate(el=>el.querySelector("input").getBoundingClientRect().left-el.querySelector("svg").getBoundingClientRect().right);
  assert.ok(searchGap>=10,"Lupa encosta no texto do cliente");

  for(const width of [1280,1366]){
    await page.setViewportSize({width,height:900});
    const situacao=page.locator(".report-filter-bar").getByLabel("Situação",{exact:true});
    const pagamento=page.locator(".report-filter-bar").getByLabel("Pagamento",{exact:true});
    assert.ok(Math.abs((await situacao.boundingBox()).width-(await pagamento.boundingBox()).width)<=2,"Pagamento e Situação precisam ter largura equivalente.");
    const dimensions=await reportSearch.evaluate(el=>{const input=el.querySelector("input"),r=el.getBoundingClientRect(),h=input.getBoundingClientRect();return {border:getComputedStyle(input).borderLeftWidth,gap:r.right-h.right};});
    assert.equal(dimensions.border,"0px");assert.ok(dimensions.gap<=14&&dimensions.gap>=0,"Campo Cliente deve usar toda a largura do contêiner.");
  }
  console.log("AUDIT_ERP_REPORT_FIELD_ALIGNMENT_PASS");

  console.log("AUDIT_ERP_REPORT_FILTERS_PASS");
  await navigate("Orçamentos");
  await page.getByRole("heading",{name:"Orçamentos salvos",exact:true}).waitFor();
  const budgetTabs=page.getByRole("navigation",{name:"Áreas do orçamento"});
  assert.equal(await budgetTabs.getByRole("button",{name:/^Orçamentos/}).getAttribute("aria-pressed"),"true");
  const savedBudget=page.locator("#budget-record-ORC-FICTICIO");
  const filters=page.getByRole("group",{name:"Filtrar orçamentos"});
  await filters.getByRole("button",{name:"Vencidos 1",exact:true}).click();
  const expired=page.locator("#budget-record-ORC-VENCIDO");
  await expired.waitFor();assert.equal(await savedBudget.count(),0);
  assert.match(await expired.getByRole("button",{name:"Converter em OS"}).getAttribute("title"),/vencido/i);
  await filters.getByRole("button",{name:"Convertidos 1",exact:true}).click();
  const converted=page.locator("#budget-record-ORC-CONVERTIDO");
  await converted.waitFor();assert.equal(await converted.getByRole("link",{name:/Abrir #OS/}).getAttribute("href"),"/?tab=os&registro=%23OS-FISCAL-CONFIRMADA");
  assert.equal(await converted.getByRole("button",{name:/Cancelar orçamento/}).count(),0);
  await filters.getByRole("button",{name:"Todos 4",exact:true}).click();
  await page.getByRole("textbox",{name:"Buscar orçamento"}).fill("ORC-FICTICIO");
  assert.equal(await page.locator(".budget-saved-list>article").count(),1);
  await page.getByRole("textbox",{name:"Buscar orçamento"}).fill("");
  const marginBudget=page.locator("#budget-record-ORC-MARGEM");
  await marginBudget.getByText("Aguardando aprovação gerencial",{exact:true}).waitFor();
  assert.ok(await marginBudget.getByRole("button",{name:"Converter em venda",exact:true}).isDisabled());
  assert.ok(await marginBudget.getByRole("button",{name:"Converter em OS",exact:true}).isDisabled());
  assert.ok(await marginBudget.getByRole("button",{name:"Link de aprovação",exact:true}).isDisabled());
  console.log("AUDIT_MINIMUM_MARGIN_APPROVAL_PASS");
  await savedBudget.locator("summary").click();
  await savedBudget.getByRole("button",{name:"Cancelar orçamento ORC-FICTICIO",exact:true}).waitFor();
  await savedBudget.locator("summary").click();
  console.log("AUDIT_BUDGET_SAFE_FILTERS_PASS");
  await savedBudget.getByRole("button",{name:"Alterar",exact:true}).click();
  await page.getByRole("heading",{name:"Editar orçamento",exact:true}).waitFor();
  assert.equal(await budgetTabs.getByRole("button",{name:"Novo orçamento",exact:true}).getAttribute("aria-pressed"),"true");
  const optionPanel=page.locator(".budget-options-review");
  await optionPanel.locator("summary").click();
  const capture=optionPanel.getByRole("button",{name:"Guardar opção com itens atuais",exact:true});
  assert.equal(await capture.isEnabled(),false);
  await page.getByPlaceholder("Digite código, produto ou serviço...",{exact:true}).fill("COBRE FICTÍCIO");
  await page.locator(".budget-item-results").getByRole("button",{name:/COBRE FICTÍCIO/}).click();
  const optionPrice=page.getByRole("spinbutton",{name:"Valor unitário COBRE FICTÍCIO",exact:true});
  await optionPrice.fill("100");
  const confirmPrices=optionPanel.getByRole("checkbox",{name:/Conferi preços, quantidades/});
  await confirmPrices.check();assert.equal(await capture.isEnabled(),true);
  await optionPrice.fill("110");assert.equal(await capture.isEnabled(),false);
  await optionPrice.fill("100");await confirmPrices.check();await capture.click();
  await optionPanel.getByRole("combobox",{name:"Opção comercial",exact:true}).selectOption("melhor");
  await optionPrice.fill("150");await confirmPrices.check();await capture.click();
  await optionPanel.getByRole("button",{name:"Usar Bom no orçamento",exact:true}).click();
  assert.equal(await optionPrice.inputValue(),"100");
  assert.equal(await optionPanel.locator("[data-tier=melhor]").getByText(/150,00/).count(),1);
  console.log("AUDIT_BUDGET_OPTION_COMPARISON_PASS");

  await budgetTabs.getByRole("button",{name:/^Orçamentos/}).click();
  await page.getByRole("heading",{name:"Orçamentos salvos",exact:true}).waitFor();
  console.log("AUDIT_BUDGET_LIST_FIRST_PASS");
  await navigate("Estoque");
  const stockSection=page.getByRole("region",{name:"Consulta de saldo do estoque",exact:true});
  await stockSection.waitFor();
  const stockTabs=page.getByRole("navigation",{name:"Áreas do estoque"});
  assert.equal(await stockTabs.getByRole("button",{name:"Consultar saldo",exact:true}).getAttribute("aria-pressed"),"true");
  const productRow=stockSection.getByRole("row").filter({hasText:"COBRE FICTÍCIO"});
  assert.match(await productRow.innerText(),/12,5.*3/s);
  await productRow.getByRole("button",{name:"Ver histórico",exact:true}).click();
  await page.getByText("Histórico filtrado: COBRE FICTÍCIO",{exact:true}).waitFor();
  assert.ok(await page.getByText("Saldo registrado por localização",{exact:true}).isVisible());
  const reservation=stockSection.locator("details.stock-location-summary");
  const reserveRow=reservation.getByRole("row").filter({hasText:"COBRE FICTÍCIO"});
  assert.deepEqual((await reserveRow.getByRole("cell").allTextContents()).slice(1,4).map(v=>v.trim()),["12,5 M","4 M","8,5 M"]);
  await reserveRow.getByText("1 OS",{exact:true}).click();
  assert.ok(await reserveRow.getByText("#OS-RESERVA-FICTICIA • 4 M",{exact:true}).isVisible());
  console.log("AUDIT_OS_STOCK_RESERVATION_PASS");
  assert.ok(await page.getByRole("row").filter({hasText:"COBRE FICTÍCIO"}).filter({hasText:"28/12/2026"}).getByText("28/12/2026",{exact:true}).isVisible());
  await stockTabs.getByRole("button",{name:"Ferramentas por veículo",exact:true}).click();
  await page.getByText("Cadastrar ferramenta no veículo",{exact:true}).waitFor();
  assert.equal(await stockSection.count(),0);
  await stockTabs.getByRole("button",{name:"Movimentar",exact:true}).click();
  await page.getByRole("heading",{name:"Registrar movimento de estoque",exact:true}).waitFor();
  await stockTabs.getByRole("button",{name:"Consultar saldo",exact:true}).click();
  await page.getByText("Histórico filtrado: COBRE FICTÍCIO",{exact:true}).waitFor();
  console.log("AUDIT_STOCK_QUERY_FIRST_PASS");

  console.log("AUDIT_WORK_REPORT_COUNT_PASS");
  console.log("AUDIT_REPORT_BADGE_PASS");
  await navigate("Funcionários");
  const staff=page.getByRole("row").filter({hasText:"TÉCNICO FICTÍCIO"});
  assert.equal(await staff.locator(".workflow-status").getAttribute("data-proar-tone"),"amber");
  await staff.getByRole("button",{name:"Editar ficha",exact:true}).click();
  const job=page.getByPlaceholder("Ex.: Técnico de Campo, Gerente comercial",{exact:true});
  assert.equal(await job.inputValue(),"Técnico de Campo");
  await job.fill("Supervisor técnico");
  await page.getByRole("button",{name:"Permissões de Acesso",exact:true}).click();
  await page.locator(".role-pills").getByRole("button",{name:"Administrador",exact:true}).click();
  await page.getByRole("button",{name:"Dados Gerais",exact:true}).click();
  assert.equal(await job.inputValue(),"Supervisor técnico","O perfil não pode sobrescrever o cargo");
  console.log("AUDIT_EMPLOYEE_JOB_TITLE_PASS");
  await page.getByRole("button",{name:"Assinatura padrão",exact:true}).click();
  await readable(".employee-signature h3");await readable(".employee-signature p");
  console.log("AUDIT_EMPLOYEE_SIGNATURE_PASS");
  await page.getByRole("button",{name:"Comissões & Histórico",exact:true}).click();
  await page.getByText("OS VINCULADAS",{exact:true}).waitFor();
  const tabs=page.locator(".employee-tabs");
  assert.ok(await tabs.evaluate(e=>e.scrollWidth<=e.clientWidth+1),"Abas da ficha extrapolam a largura");
  await page.getByRole("button",{name:"Equipe",exact:true}).click();
  await page.getByRole("button",{name:"Novo funcionário",exact:true}).click();
  await page.getByText("Cadastro integrado de funcionários",{exact:true}).waitFor();
  const password=page.getByPlaceholder("Crie uma senha segura",{exact:true});
  const employeeName=page.getByLabel("Nome completo do funcionário",{exact:true});
  const employeeUser=page.getByLabel("Nome de usuário",{exact:true});
  // Exercise the same native keyboard events used by the operator.
  await employeeName.click();
  await page.waitForFunction(()=>document.activeElement?.getAttribute("placeholder")==="Nome completo");
  await employeeName.pressSequentially("Pessoa Ficticia",{delay:45});
  await employeeUser.click();
  await page.waitForFunction(()=>document.activeElement?.getAttribute("placeholder")==="Ex.: tiago.viana");
  await employeeUser.pressSequentially("pessoa.ficticia",{delay:45});
  assert.equal(await employeeName.inputValue(),"Pessoa Ficticia");
  assert.equal(await employeeUser.inputValue(),"pessoa.ficticia");
  const saveEmployee=page.getByRole("button",{name:"Salvar registro",exact:true});
  await password.click();
  await page.waitForFunction(()=>document.activeElement?.getAttribute("placeholder")==="Crie uma senha segura");
  await password.pressSequentially("abc123",{delay:45});
  assert.equal(await password.inputValue(),"abc123");
  await page.waitForFunction(()=>document.querySelector('input[placeholder="Crie uma senha segura"]')?.getAttribute("aria-invalid")==="true");
  assert.ok(await saveEmployee.isDisabled(),"Senha fraca deve impedir gravação");
  await page.getByRole("alert").filter({hasText:/A nova senha precisa conter/}).waitFor();
  await password.click();
  await password.press("Control+A");
  await password.press("Backspace");
  await password.pressSequentially("Tecnico12345",{delay:45});
  assert.equal(await password.inputValue(),"Tecnico12345");
  await page.waitForFunction(()=>document.querySelector('input[placeholder="Crie uma senha segura"]')?.getAttribute("aria-invalid")==="false");
  await page.waitForFunction(()=>Array.from(document.querySelectorAll(".modal-actions button")).some(button=>button.textContent.includes("Salvar registro")&&!button.disabled));
  assert.equal(await employeeName.inputValue(),"Pessoa Ficticia");
  assert.equal(await employeeUser.inputValue(),"pessoa.ficticia");
  assert.ok(await saveEmployee.isEnabled(),"Senha válida e campos preenchidos devem permitir gravação");
  await page.getByRole("button",{name:"Cancelar",exact:true}).click();
  console.log("AUDIT_EMPLOYEE_FORM_PASS");
  await navigate("Obras");
  assert.equal(await page.getByText(/A carregar|A consultar a base principal/).count(),0);
  await page.getByRole("button",{name:"Alterar obra",exact:true}).click();
  const renameDialog=page.getByRole("dialog",{name:"Alterar nome da obra",exact:true});
  await renameDialog.waitFor();
  assert.equal(await renameDialog.getByLabel("Nome da obra",{exact:true}).inputValue(),"Obra fictícia");
  assert.ok(await renameDialog.getByRole("button",{name:"Salvar nome",exact:true}).isDisabled());
  await renameDialog.getByRole("button",{name:"Cancelar",exact:true}).click();
  await renameDialog.waitFor({state:"hidden"});
  assert.ok(!mutations.includes("/api/work-projects"),"Abertura ou cancelamento não deve alterar a obra");
  console.log("AUDIT_WORK_RENAME_LAYOUT_PASS");
  await navigate("Diagnósticos");await readable(".diag-kpis article small");await readable(".diag-kpis article strong");
  console.log("AUDIT_DIAGNOSTICS_PASS");
  await navigate("Ordens de serviço");
  const toolbar=page.getByRole("group",{name:"Ferramentas do cabeçalho"});
  const ia=toolbar.getByRole("button",{name:"Abrir ProAR IA",exact:true});
  const help=toolbar.getByRole("button",{name:"Como fazer?",exact:true});
  await ia.waitFor({state:"visible"});await help.waitFor({state:"visible"});
  const iaBox=await ia.boundingBox(),helpBox=await help.boundingBox();
  assert.ok(iaBox.y<130&&helpBox.y<130,"Launchers must stay in header, not above table");
  await help.click();
  await page.getByRole("heading",{name:"Ordens de serviço",exact:true}).first().waitFor();
  assert.equal(await toolbar.getByRole("button",{name:"Fechar guia",exact:true}).count(),1);
  await toolbar.getByRole("button",{name:"Fechar guia",exact:true}).click();
  await ia.click();await page.getByRole("dialog",{name:"ProAR IA",exact:true}).waitFor();
  await page.getByRole("button",{name:"Fechar assistente",exact:true}).click();
  console.log("AUDIT_GLOBAL_DOCK_PASS");
  async function checkHeader(expectedLabel){
   const header=page.locator(".topbar[data-compact-actions=true]");
   await header.waitFor();
   const bounds=await header.evaluate(el=>{const rect=el.getBoundingClientRect();const actions=el.querySelector(".top-actions").getBoundingClientRect();const children=[...el.querySelector(".top-actions").children].map(node=>node.getBoundingClientRect());return {header:[rect.left,rect.right],actions:[actions.left,actions.right],centers:children.map(r=>r.top+r.height/2),cta:el.querySelector(".proar-header-primary")?.innerText,wrap:getComputedStyle(el.querySelector(".top-actions")).flexWrap,toolWrap:getComputedStyle(el.querySelector(".header-action-group")).flexWrap};});
   assert.equal(bounds.cta,expectedLabel);
   assert.equal(bounds.wrap,"nowrap");assert.equal(bounds.toolWrap,"nowrap");
   assert.ok(Math.max(...bounds.centers)-Math.min(...bounds.centers)<3,"Ações do cabeçalho quebraram a linha "+JSON.stringify(bounds));
   assert.ok(bounds.actions[0]>=bounds.header[0]-1&&bounds.actions[1]<=bounds.header[1]+1,"Ações escaparam do cabeçalho "+JSON.stringify(bounds));
  }
  for(const width of [1280,1366]){
   await page.setViewportSize({width,height:768});
   await navigate("Ordens de serviço");
   await checkHeader("Nova OS");
   await navigate("Clientes");
   await checkHeader("Novo cliente");
   console.log("AUDIT_ERP_SINGLE_HEADER_PASS="+width);
  }
  // Global compact shell: identity and original appearance controls move into
  // one keyboard-accessible profile panel in all ERP modules.
  const profileTrigger=page.getByRole("button",{name:"Perfil e empresa",exact:true});
  const profilePanel=page.locator("#erp-profile-panel");
  const shellHeader=page.locator(".erp-compact-shell-header");
  assert.equal(await page.locator(".proar-company-strip").count(),0);
  assert.equal(await profileTrigger.getAttribute("aria-expanded"),"false");
  assert.ok((await shellHeader.boundingBox()).height<=72,"Cabeçalho ERP deve ser compacto");
  await profileTrigger.click();
  await profilePanel.waitFor({state:"visible"});
  const identity=await profilePanel.innerText();
  assert.match(identity,/Auditoria fictícia/);
  assert.match(identity,/12\.345\.678\/0001-90/);
  assert.match(identity,/Exemplo\/SP/);
  assert.match(identity,/Operador fictício/);
  assert.match(identity,/Administrador/);
  assert.equal(await profilePanel.getByRole("link",{name:"Abrir ProAR Mobile",exact:true}).count(),1);
  assert.equal(await profilePanel.getByRole("button",{name:"Bloquear ou trocar usuário",exact:true}).count(),1);
  await profilePanel.getByRole("button",{name:"Aparência",exact:true}).click();
  const theme=profilePanel.getByLabel("Tema do sistema",{exact:true});
  await theme.waitFor({state:"visible"});
  await theme.selectOption("light");
  await page.waitForFunction(()=>document.documentElement.dataset.proarSystemTheme==="light");
  await theme.selectOption("dark");
  await page.waitForFunction(()=>document.documentElement.dataset.proarSystemTheme==="dark");
  await page.keyboard.press("Escape");
  assert.equal(await profileTrigger.getAttribute("aria-expanded"),"false");
  assert.equal(await profileTrigger.evaluate(el=>document.activeElement===el),true);
  assert.equal(await page.locator(".sidebar nav .erp-nav-item[aria-current=page]:visible").count(),1);
  const inactiveNav=page.locator(".sidebar nav .erp-nav-item:not([aria-current=page]):visible").first();
  // A transient hover from the preceding browser interactions legitimately
  // highlights a row. Exercise both states explicitly and wait for its
  // background transition to finish rather than sampling a moving target.
  await inactiveNav.hover();
  assert.equal(await inactiveNav.evaluate(el=>el.matches(":hover")),true);
  await page.waitForFunction(()=>[...document.querySelectorAll(".sidebar nav .erp-nav-item:not([aria-current=page])")].some(el=>el.matches(":hover")&&getComputedStyle(el).backgroundColor!=="rgba(0, 0, 0, 0)"));
  await profileTrigger.hover();
  assert.equal(await inactiveNav.evaluate(el=>el.matches(":hover")),false);
  try{
    await page.waitForFunction(()=>[...document.querySelectorAll(".sidebar nav .erp-nav-item:not([aria-current=page])")].filter(el=>el.getClientRects().length>0).every(el=>!el.matches(":hover")&&getComputedStyle(el).backgroundColor==="rgba(0, 0, 0, 0)"&&getComputedStyle(el).borderTopColor==="rgba(0, 0, 0, 0)"),null,{timeout:3000});
  }catch(error){
    console.error("AUDIT_ERP_NAV_COMPUTED",await page.locator(".sidebar nav .erp-nav-item:not([aria-current=page]):visible").evaluateAll(rows=>rows.map(el=>({label:el.getAttribute("aria-label"),hover:el.matches(":hover"),bg:getComputedStyle(el).backgroundColor,border:getComputedStyle(el).borderTopColor}))));
    throw error;
  }
  assert.equal(await inactiveNav.evaluate(el=>getComputedStyle(el).backgroundColor),"rgba(0, 0, 0, 0)");
  assert.equal(await inactiveNav.evaluate(el=>getComputedStyle(el).borderTopColor),"rgba(0, 0, 0, 0)");
  await page.setViewportSize({width:390,height:844});
  await profileTrigger.waitFor({state:"visible"});
  await profileTrigger.click();
  await profilePanel.waitFor({state:"visible"});
  const profileBox=await profilePanel.boundingBox();
  assert.ok(profileBox.x>=0&&profileBox.x+profileBox.width<=391,"Perfil deve caber no celular");
  await profileTrigger.click();
  await page.setViewportSize({width:1366,height:900});
  console.log("AUDIT_COMPACT_ERP_SHELL_PASS");
  await navigate("Vendas");
  const tile=page.locator(".pdv-catalog>button").filter({hasText:"SERVIÇO FICTÍCIO"}).first();
  await tile.waitFor({state:"visible"});
  await readable(".pdv-catalog .pdv-catalog-meta>strong");
  const grid=page.locator(".pdv-catalog");
  assert.equal(await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length),3);
  const color=await tile.evaluate(el=>getComputedStyle(el).backgroundColor);
  assert.match(color,/rgb\(40, 36, 62\)/);
  console.log("AUDIT_PDV_DARK_PASS");
  const protectedTile=page.locator(".pdv-catalog>button").filter({hasText:"COBRE FICTÍCIO"}).first();
  await protectedTile.click();
  const cart=page.getByRole("complementary",{name:"Carrinho da venda",exact:true});
  await cart.getByText("Margem abaixo da política: informe o motivo para autorizar.",{exact:true}).waitFor();
  assert.ok(await cart.getByRole("button",{name:"Finalizar venda",exact:true}).isVisible());
  await cart.getByRole("button",{name:"Limpar",exact:true}).click();
  assert.equal(await cart.getByText("Margem abaixo da política: informe o motivo para autorizar.",{exact:true}).count(),0);
  console.log("AUDIT_PDV_MANAGER_MARGIN_PASS");
  await navigate("Atividades");
  await page.getByText("Carregando o histórico de atividades…",{exact:true}).waitFor();
  assert.equal(await page.locator(".activity-loading-skeleton article").count(),5);
  assert.equal(await page.getByText("Nenhuma atividade encontrada.",{exact:true}).count(),0);
  const history=page.getByLabel("Histórico de atividades");
  await history.waitFor();
  assert.equal(await page.locator(".activity-loading-skeleton").count(),0);
  assert.match(await history.innerText(),/CLIENTE DA AUDITORIA/);
  const activityStart=page.getByLabel("Data inicial",{exact:true});
  await activityStart.fill("29/12/2026");
  await page.getByText("Nenhuma atividade encontrada.",{exact:true}).waitFor();
  await page.getByLabel("Data final",{exact:true}).fill("28/12/2026");
  await page.getByRole("alert").filter({hasText:/data inicial não pode ser posterior/}).waitFor();
  await activityStart.fill("28/12/2026");
  await history.getByText("Cliente atualizado",{exact:true}).waitFor();
  await history.locator("summary").click();
  await history.locator(".activity-changes").waitFor({state:"visible"});
  assert.match(await history.innerText(),/28\/12\/2026/);
  assert.match(await history.innerText(),/\(17\) 2122-2806/);
  assert.doesNotMatch(await history.innerText(),/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  console.log("AUDIT_ERP_ACTIVITY_LOCALE_PASS");
  console.log("AUDIT_ACTIVITY_LOADING_PASS");
  await navigate("Painel inicial");
  const dashboardFinance=page.locator(".panel.financial");
  await dashboardFinance.getByText("RESULTADO PREVISTO DA CARTEIRA",{exact:true}).waitFor();
  assert.match(await dashboardFinance.innerText(),/A receber[\s\S]*1\.349,97/);
  assert.match(await dashboardFinance.innerText(),/toda a carteira/);
  for(const width of [1280,1366]){
    await page.setViewportSize({width,height:768});
    const total=dashboardFinance.locator(".finance-total");
    assert.match(await total.locator("strong").innerText(),/-R\$\s*1\.103,53/);
    const gap=await total.evaluate(el=>el.querySelector("span").getBoundingClientRect().top-el.querySelector("strong").getBoundingClientRect().bottom);
    assert.ok(gap>=6,"Resultado previsto sobrepõe a pílula: "+gap);
    console.log("AUDIT_ERP_FINANCE_CARD_PASS="+width);
  }
  for(const width of [320,390,430]){
    await page.setViewportSize({width,height:844});
    const finance=await dashboardFinance.boundingBox();
    const actions=await page.locator(".dashboard-operational-grid .panel.alerts").boundingBox();
    assert.ok(finance&&actions&&Math.abs(finance.x-actions.x)<2&&Math.abs(finance.width-actions.width)<2&&actions.y>=finance.y+finance.height-1,"Resumo financeiro e próximas ações devem ocupar linhas completas");
    assert.ok(finance.x>=0&&finance.x+finance.width<=width+1);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  }
  console.log("AUDIT_ERP_MOBILE_DASHBOARD_STACK_PASS");
  await page.setViewportSize({width:1366,height:900});
  const dashboardTotal=await page.getByRole("group",{name:"Prioridades das ações"}).getByRole("button",{name:/^Todas/}).innerText();
  await navigate("Central de pendências");
  const centralTotal=await page.locator(".operations-summary article").filter({hasText:"TOTAL"}).locator("strong").innerText();
  assert.equal(Number(dashboardTotal.match(/\d+/)?.[0]),Number(centralTotal));
  await navigate("Financeiro");
  // A successful but malformed auxiliary response must not crash Financeiro.
  await page.getByText("Consulta indisponível",{exact:true}).waitFor({state:"visible"});
  assert.match(await page.locator(".finance-kpi.receivable").innerText(),/1\.349,97/);
  console.log("AUDIT_FINANCE_AUXILIARY_FAILURE_PASS");
  const financeNav=page.getByRole("navigation",{name:"Áreas do financeiro",exact:true});
  await financeNav.getByRole("button",{name:"Recorrência",exact:true}).click();
  const annualPanel=page.locator('details[aria-label="Plano anual de manutenção"]');await annualPanel.locator("summary").click();
  await annualPanel.getByLabel("Identificador do plano").fill("MAN-FICTICIO");
  await annualPanel.getByLabel("Cliente do plano").selectOption(customer.id);
  await annualPanel.getByLabel("Equipamentos por visita").fill("2");
  await annualPanel.getByLabel("Escopo do serviço").fill("Dois aparelhos fictícios, higienização.");
  const planYear=new Date().getUTCFullYear()+1;
  await annualPanel.getByLabel("Início da vigência").fill(`${planYear}-01-01`);
  await annualPanel.getByLabel("Primeiro vencimento do plano").fill(`${planYear}-01-31`);
  await annualPanel.getByLabel("Primeira visita prevista").fill(`${planYear}-01-31`);
  await annualPanel.getByLabel("Mensalidade acordada (R$)").fill("100,00");
  await annualPanel.getByLabel("Reajuste estimado na renovação (%)").fill("5,00");
  await annualPanel.getByRole("button",{name:"Simular plano anual"}).click();
  const annualPreview=annualPanel.getByRole("region",{name:"Prévia do plano anual"});await annualPreview.waitFor();
  await annualPreview.getByText(`Visita 2 · 31/07/${planYear}`,{exact:true}).waitFor();
  await annualPreview.getByText(`12/12 · 31/12/${planYear}`,{exact:true}).waitFor();
  assert.match(await annualPreview.innerText(),/1\.200,00/);assert.match(await annualPreview.innerText(),/105,00/);
  assert.equal(await annualPreview.getByText("Simulação somente. Nenhum registro foi criado por simular.",{exact:true}).count(),1);
  for(const width of [320,390,1366]){await page.setViewportSize({width,height:900});assert.ok(await annualPanel.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1));}
  assert.ok(!mutations.includes("/api/operations"));console.log("AUDIT_PRIVATE_ANNUAL_PLAN_PREVIEW_PASS");
  await page.setViewportSize({width:1366,height:900});
  const annualSave=annualPanel.getByRole("button",{name:"Salvar rascunho anual",exact:true});
  assert.equal(await annualSave.isEnabled(),false);
  await annualPanel.getByLabel("Motivo do registro ou revisão").fill("Registro fictício para homologação.");
  await annualPanel.getByLabel("Confirmo o cliente, escopo, vigência e valores. Salvar apenas rascunho.").check();
  await annualPanel.getByLabel("Mensalidade acordada (R$)").fill("101,00");
  assert.equal(await annualSave.count(),0);
  await annualPanel.getByLabel("Mensalidade acordada (R$)").fill("100,00");
  await annualPanel.getByRole("button",{name:"Simular plano anual"}).click();
  await annualPanel.getByLabel("Confirmo o cliente, escopo, vigência e valores. Salvar apenas rascunho.").check();
  await annualSave.click();
  await annualPanel.getByText("Rascunho confirmado. Nenhuma OS ou parcela foi gerada.",{exact:true}).waitFor();
  assert.equal(annualFixtureWrites.length,1);assert.equal(await annualSave.isEnabled(),false);
  console.log("AUDIT_PRIVATE_ANNUAL_PLAN_DRAFT_PASS");
  const activation=page.locator('details[aria-label="Conferência de ativação anual"]');await activation.locator("summary").click();
  const savedPlan=modules["Planos privados de manutenção"][0];await activation.getByLabel("Rascunho registrado").selectOption(savedPlan.id);
  await activation.getByRole("button",{name:"Conferir geração prevista"}).click();
  const activationPreview=activation.getByRole("region",{name:"Geração prevista do plano"});await activationPreview.waitFor();
  await activationPreview.getByText("12 títulos a receber (não gerados)",{exact:true}).waitFor();
  await activationPreview.getByText("2 visitas a programar (não agendadas)",{exact:true}).waitFor();
  assert.equal(await activationPreview.getByText("FIN-CTR-MAN-FICTICIO-12",{exact:true}).count(),1);
  const reviewSave=activation.getByRole("button",{name:"Registrar conferência anual",exact:true});assert.equal(await reviewSave.isEnabled(),false);
  for(const width of [320,390,1366]){await page.setViewportSize({width,height:900});assert.ok(await activation.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1));}
  await activation.getByLabel("Evidência de aceite").selectOption("Contrato assinado conferido");
  await activation.getByLabel("Referência do aceite").fill("CONTRATO-FIXTURE");
  await activation.getByLabel("Motivo da conferência").fill("Aceite fictício para homologação.");
  await activation.getByLabel("Confirmo o aceite e o plano previsto. Registrar somente a conferência.").check();
  const priorTitles=modules.Financeiro.length,priorOrders=orders.length;await reviewSave.click();
  await activation.getByText("Conferência registrada. O plano não foi ativado e nenhum título ou OS foi criado.",{exact:true}).waitFor();
  assert.equal(annualReviewWrites.length,1);assert.equal(modules.Financeiro.length,priorTitles);assert.equal(orders.length,priorOrders);
  assert.equal(await reviewSave.count(),0);console.log("AUDIT_PRIVATE_ANNUAL_PLAN_ACTIVATION_REVIEW_PASS");
  const activateButton=activation.getByRole("button",{name:"Ativar plano e gerar títulos e OS",exact:true});
  await activateButton.waitFor();assert.equal(await activateButton.isEnabled(),false);
  await activation.getByRole("button",{name:"Conferir geração prevista"}).click();
  await activation.getByLabel("Motivo da ativação").fill("Geração fictícia autorizada na homologação.");
  await activation.getByLabel(/Confirmo a ativação:/).check();
  for(const width of [320,390,1366]){await page.setViewportSize({width,height:900});assert.ok(await activation.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1));}
  await activateButton.click();await activation.getByText(/Plano ativado: 12 títulos em aberto e duas OS/).waitFor();
  assert.equal(annualGenerationWrites.length,1);assert.equal(modules.Financeiro.length,priorTitles+12);assert.equal(orders.length,priorOrders+2);
  await activation.getByText(/Ativo · 12 títulos gerados e 2 OS vinculadas/).waitFor();
  assert.equal(await activateButton.count(),0);
  console.log("AUDIT_PRIVATE_ANNUAL_PLAN_GENERATE_PASS");
  const life=activation.getByLabel("Revisão de vigência anual",{exact:true});
  await life.locator("summary").click();
  const lifeSave=life.getByRole("button",{name:"Registrar revisão de vigência",exact:true});assert.equal(await lifeSave.isEnabled(),false);
  await life.getByRole("button",{name:"Conferir situação atual",exact:true}).click();
  await life.locator("select").nth(0).selectOption("Cancelamento");
  await life.locator("select").nth(1).selectOption("Solicitação do cliente conferida");
  await life.getByLabel("Referência da evidência").fill("Solicitação fictícia 123");
  await life.getByLabel("Motivo da revisão").fill("Conferência gerencial antes da decisão.");
  await life.getByRole("checkbox").check();
  for(const width of [320,390,1366]){await page.setViewportSize({width,height:900});assert.ok(await life.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1));}
  await lifeSave.click();await life.getByText("Conferência registrada. Nenhuma mensalidade, visita ou vigência foi alterada.",{exact:true}).waitFor();
  assert.equal(annualLifecycleWrites.length,1);assert.equal(modules.Financeiro.length,priorTitles+12);assert.equal(orders.length,priorOrders+2);
  assert.ok(modules.Financeiro.slice(priorTitles).every(t=>t.status==="Em aberto"));assert.ok(orders.slice(priorOrders).every(o=>o.status==="Rascunho"));
  await life.getByText("Histórico de conferências (1)",{exact:true}).waitFor();
  console.log("AUDIT_PRIVATE_ANNUAL_LIFECYCLE_REVIEW_PASS");
  const decision=life.getByLabel("Prévia de decisão de vigência",{exact:true});
  await decision.locator("summary").click();
  const decisionBtn=decision.getByRole("button",{name:"Simular decisão",exact:true});
  assert.equal(await decisionBtn.isEnabled(),false);
  await decision.getByLabel("Data proposta da decisão").fill(`${planYear}-03-31`);
  const beforeDecision=annualLifecycleWrites.length;
  await decisionBtn.click();
  const sim=decision.getByRole("region",{name:"Resultado da simulação de vigência",exact:true});
  await sim.waitFor();
  assert.equal(await sim.getByText(/Avaliar cobrança futura ·/).count(),9);
  assert.match(await sim.innerText(),/900,00/);
  assert.equal(await sim.getByText("Avaliar visita futura",{exact:true}).count(),1);
  for(const width of [320,390,1366]){await page.setViewportSize({width,height:900});assert.ok(await decision.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1));}
  assert.equal(annualLifecycleWrites.length,beforeDecision);assert.equal(modules.Financeiro.length,priorTitles+12);assert.equal(orders.length,priorOrders+2);
  await decision.locator("select").selectOption("Renovação");
  await decision.getByLabel("Data proposta da decisão").fill(`${planYear+1}-01-01`);
  await decisionBtn.click();await decision.getByRole("alert").waitFor();
  assert.match(await decision.getByRole("alert").innerText(),/última conferência/);
  console.log("AUDIT_PRIVATE_ANNUAL_DECISION_PREVIEW_PASS");


  const visitId=orders[priorOrders].id;
  const linkedVisit=activation.getByRole("button",{name:`Abrir visita ${visitId}`,exact:true});
  // Both the live visit list and the lifecycle review have two unscheduled visits.
  assert.equal(await activation.locator('section[aria-label="Plano anual ativado"] > div').getByText("Sem agendamento confirmado",{exact:true}).count(),2);
  assert.equal(await life.getByText("Sem agendamento confirmado",{exact:true}).count(),2);
  await linkedVisit.click();
  const visitDetails=page.locator(".order-detail-modal");
  await visitDetails.getByText("Inclusa no plano anual",{exact:true}).first().waitFor();
  assert.ok(await visitDetails.getByText(/Sem agendamento confirmado/).count());
  // Select the operational status control, not the header status badge or a label wrapper.
  const scheduleStatus=visitDetails.locator(".os-operation-card select").filter({has:page.locator("option").filter({hasText:/^Rascunho$/})});
  await scheduleStatus.waitFor({state:"attached"});
  assert.equal(await scheduleStatus.count(),1);
  assert.equal(await scheduleStatus.inputValue(),"Rascunho");
  assert.deepEqual(await scheduleStatus.locator("option").allTextContents(),["Rascunho","Agendada","Cancelada"]);
  for(const width of [320,390,1366]){
   await page.setViewportSize({width,height:900});
   assert.ok(await visitDetails.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1));
  }
  assert.equal(annualGenerationWrites.length,1);
  await visitDetails.getByRole("button",{name:"Fechar",exact:true}).first().click();
  await navigate("Financeiro");
  console.log("AUDIT_PRIVATE_ANNUAL_VISIT_LINK_PASS");
  // Restore the independent mock financial and agenda fixtures for later checks.
  modules.Financeiro.splice(priorTitles);orders.splice(priorOrders);delete modules["Ativações de manutenção"];delete modules["Revisões de vigência de manutenção"];sourceFixtureRevision++;
  await page.reload();


  await financeNav.getByRole("button",{name:"Fluxo de caixa",exact:true}).click();
  const cash=page.getByRole("region",{name:"Previsão de caixa com títulos registrados"});
  await cash.getByRole("heading",{name:"Fluxo de caixa • próximos 90 dias",exact:true}).waitFor();
  await cash.getByText("Consultar valores diários",{exact:true}).click();
  assert.equal(await cash.locator("tbody tr").count(),90);
  const cashPeriod=cash.getByRole("combobox",{name:"Período do fluxo de caixa"});
  await cashPeriod.selectOption("30");assert.equal(await cash.locator("tbody tr").count(),30);
  await cashPeriod.selectOption("60");assert.equal(await cash.locator("tbody tr").count(),60);
  await financeNav.getByRole("button",{name:"Gestão",exact:true}).click();
  await page.getByRole("heading",{name:"Comissões do mês",exact:true}).waitFor();
  await page.getByText(/Sem evidência de recebimento, a comissão não é liberada/).waitFor();
  console.log("AUDIT_FINANCE_90_AND_COMMISSION_RULE_PASS");
  const billingPanel=page.locator('details[aria-label="Fechamento financeiro das ordens de serviço"]');
  await billingPanel.locator("summary").click();
  const billingRow=billingPanel.getByRole("row").filter({hasText:"#OS-FISCAL-CONFIRMADA"});
  await billingRow.getByRole("button",{name:"Conferir valor",exact:true}).click();
  const review=billingPanel.getByRole("region",{name:"Conferir valor acordado da OS"});
  await review.waitFor();
  const register=review.getByRole("button",{name:"Registrar conta a receber",exact:true});
  assert.equal(await register.isEnabled(),false);
  const billingDay=new Date().toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"});
  await review.getByLabel("Valor acordado (R$)",{exact:true}).fill("200,00");
  await review.getByLabel("Competência da receita",{exact:true}).fill(billingDay);
  await review.getByLabel("Vencimento do título",{exact:true}).fill(billingDay);
  await review.getByLabel("Origem da conferência",{exact:true}).fill("Proposta fictícia confirmada");
  assert.equal(await register.isEnabled(),false);
  await review.getByRole("checkbox").check();
  assert.equal(await register.isEnabled(),true);
  await review.getByLabel("Valor acordado (R$)",{exact:true}).fill("201,00");
  assert.equal(await register.isEnabled(),false);
  await review.getByRole("button",{name:"Cancelar conferência",exact:true}).click();
  assert.equal(await review.count(),0);
  assert.ok(!mutations.includes("/api/operations"));
  console.log("AUDIT_MANAGER_OS_BILLING_REVIEW_PASS");

  console.log("AUDIT_DASHBOARD_RECONCILIATION_PASS");
  await navigate("Configurações");
  const cnpj=page.getByLabel("CNPJ",{exact:true});
  await cnpj.waitFor();
  assert.equal(await cnpj.inputValue(),"12.345.678/0001-90");
  const phone=page.getByLabel("Telefone",{exact:true});
  assert.equal(await phone.inputValue(),"(17) 2122-2806");
  const removeLogo=page.locator(".logo-remove");
  if(await removeLogo.isVisible()){
   const horizontal=await removeLogo.evaluate(el=>{const r=el.querySelector("svg").getBoundingClientRect();const t=document.createRange();t.selectNodeContents(el);const p=t.getBoundingClientRect();return getComputedStyle(el).display==="inline-flex"&&getComputedStyle(el).alignItems==="center"&&r.left>=p.left-2;});
   assert.ok(horizontal,"Ícone de remover logomarca desalinhado");
  }
  console.log("AUDIT_ERP_SETTINGS_MASKS_PASS");
  for(const width of [1280,1366]){
    await page.setViewportSize({width,height:900});
    const address=page.getByLabel("Endereço completo",{exact:true});
    const cityField=page.getByLabel("Cidade",{exact:true});
    const leftField=page.getByLabel("Razão social / Nome empresarial",{exact:true});
    const a=await address.boundingBox(),c=await cityField.boundingBox(),l=await leftField.boundingBox();
    assert.ok(Math.abs(a.x-l.x)<=2&&Math.abs(a.x+a.width-c.x-c.width)<=2,"Endereço completo deve usar as duas colunas.");
  }
  console.log("AUDIT_ERP_SETTINGS_ADDRESS_PASS");
  // Extend fixtures only after financial/cadastro checks: no write endpoints allowed.
  customer.phone="17912345678";activityCustomer.phone="a conferir";activityCustomer.contacts=[{id:"CONTACT-FIXTURE",name:"Responsável fictício",role:"Comercial",phone:"+55 (17) 91234-5678"}];
  for(let index=1;index<=25;index++)auditRows.push({...auditRows[0],id:"AUD-EXTRA-"+index,action:"Evento fictício "+index,createdAt:new Date(Date.UTC(2026,11,29,0,index)).toISOString(),displayName:"Operador fictício",...(index===1?{user:"AUDIT-FIXTURE-USER",module:"CLIENTE DA AUDITORIA"}:{})});
  modules.Compras=[{id:"COMPRA-FICTICIA",name:"COMPRA FICTÍCIA",status:"Pedido enviado",date:"2026-12-28",value:20,purchaseItems:[{id:"ITEM-FICTICIO",productId:"PROD-FICTICIO",description:"COBRE FICTÍCIO",quantity:1,unitValue:20}]}];
  await page.goto(base+"/?tab=clientes");
  const customerSearch=page.locator(".customer-directory .customer-directory-search .list-search");
  await customerSearch.waitFor({state:"visible"});
  const fixtureCustomer=page.getByRole("row").filter({hasText:customer.name});
  await fixtureCustomer.waitFor();
  assert.match(await fixtureCustomer.locator(".customer-directory-contact").innerText(),/\(17\) 91234-5678/);
  assert.ok(await customerSearch.evaluate(el=>{const input=el.querySelector("input");return getComputedStyle(input).borderLeftWidth==="0px"&&input.getBoundingClientRect().right<=el.getBoundingClientRect().right+1;}));
  assert.equal(await page.locator(".customer-directory-pagination>label").evaluate(el=>getComputedStyle(el).whiteSpace),"nowrap");
  await fixtureCustomer.locator(".customer-directory-person").click();
  assert.match(await page.getByRole("complementary",{name:"Resumo do cliente"}).innerText(),/\(17\) 91234-5678/);
  console.log("AUDIT_ERP_CUSTOMER_DIRECTORY_PASS");
  await page.getByRole("navigation",{name:"Situação dos clientes"}).getByRole("button",{name:/Contato a revisar/}).click();
  const contactReviewPanel=page.getByRole("region",{name:"Revisão de contatos",exact:true});await contactReviewPanel.waitFor();
  await contactReviewPanel.getByRole("button",{name:/Número em outros cadastros/}).click();
  await fixtureCustomer.waitFor();const linkedCustomer=page.getByRole("row").filter({hasText:activityCustomer.name});await linkedCustomer.waitFor();
  await contactReviewPanel.getByRole("button",{name:/Formato a conferir/}).click();
  await linkedCustomer.waitFor();assert.equal(await fixtureCustomer.count(),0);
  await linkedCustomer.locator(".customer-directory-person").click();
  const contactReviewEvidence=page.getByRole("region",{name:"Evidências da revisão",exact:true});await contactReviewEvidence.waitFor();
  assert.match(await contactReviewEvidence.innerText(),/Contato · Responsável fictício/);assert.match(await contactReviewEvidence.innerText(),/Mesmo número em 1 outro/);
  await contactReviewPanel.getByRole("button",{name:/Contato\/unidade com número/}).click();await linkedCustomer.waitFor();assert.equal(await fixtureCustomer.count(),0);
  await contactReviewPanel.getByRole("button",{name:/Sem número principal válido/}).click();await linkedCustomer.waitFor();
  await page.getByRole("navigation",{name:"Situação dos clientes"}).getByRole("button",{name:/Todos/}).click();
  console.log("AUDIT_CUSTOMER_CONTACT_REVIEW_PASS");
  await navigate("Atividades");
  const activityHistory=page.getByLabel("Histórico de atividades");
  await activityHistory.waitFor();
  const actor=activityHistory.locator(".activity-entry footer").first();
  assert.ok(await actor.evaluate(el=>{const icon=el.querySelector("svg").getBoundingClientRect(),text=el.querySelector("span").getBoundingClientRect();return Math.abs(text.left-icon.right)<=10;}));
  assert.equal(await page.getByLabel("Buscar ação, registro, usuário ou módulo",{exact:true}).getAttribute("placeholder"),"Buscar no histórico");
  const activityPager=page.locator(".activity-more");
  await activityPager.waitFor();
  assert.equal(await activityHistory.locator(".activity-entry").count(),20);
  const moduleSelect=page.getByRole("combobox",{name:"Filtrar por módulo"});
  const userSelect=page.getByRole("combobox",{name:"Filtrar por usuário"});
  assert.equal(await moduleSelect.locator("option").filter({hasText:"CLIENTE DA AUDITORIA"}).count(),0);
  await moduleSelect.selectOption("Outros registros");assert.equal(await activityHistory.locator(".activity-entry").count(),1);
  await moduleSelect.selectOption("Todos");
  assert.equal(await userSelect.locator("option").count(),2);
  await userSelect.selectOption("audit-fixture-user");assert.equal(await activityHistory.locator(".activity-entry").count(),20);
  await userSelect.selectOption("Todos");
  console.log("AUDIT_ACTIVITY_CANONICAL_FILTERS_PASS");

  const firstEvent=await activityHistory.locator(".activity-entry").first().innerText();
  await activityPager.getByRole("button",{name:"Próxima",exact:true}).click();
  assert.equal(await activityHistory.locator(".activity-entry").count(),6);
  assert.notEqual(await activityHistory.locator(".activity-entry").first().innerText(),firstEvent);
  await activityHistory.locator("summary").first().click();
  await activityHistory.locator(".activity-changes").first().waitFor({state:"visible"});
  await page.getByLabel("Buscar ação, registro, usuário ou módulo",{exact:true}).fill("Cliente atualizado");
  await activityHistory.getByText("Cliente atualizado",{exact:true}).waitFor();
  assert.equal(await activityHistory.locator(".activity-entry").count(),1);
  console.log("AUDIT_ERP_ACTIVITY_PAGINATION_PASS");
  for(const moduleName of ["Produtos","Serviços","Compras"]){
    await navigate(moduleName);
    const compact=page.locator('.management-module[data-proar-list-first="true"]');
    await compact.waitFor();
    await compact.locator(".customer-panel .panel-head h2").filter({hasText:moduleName.toLocaleLowerCase("pt-BR")}).waitFor();
    await page.evaluate(()=>{window.scrollTo(0,0);document.querySelector("main")?.scrollTo(0,0);});
    const row=compact.locator(".customer-panel table tbody tr").first();
    await row.waitFor();
    assert.ok((await row.boundingBox()).y+(await row.boundingBox()).height<900,"Primeiro registro deve aparecer na área inicial: "+moduleName);
    const tools=compact.locator(".catalog-list-tools");
    assert.equal(await tools.getAttribute("open"),null);
    await tools.locator(":scope > summary").click();
    assert.notEqual(await tools.getAttribute("open"),null);
    await tools.locator(":scope > summary").click();
    if(moduleName==="Compras"){
      const purchaseTools=page.locator('[data-purchase-tools="true"]');
      assert.equal(await purchaseTools.getAttribute("open"),null);
      await purchaseTools.locator(":scope > summary").click();
      await purchaseTools.getByRole("heading",{name:"Recebimento por item — parcial ou total",exact:true}).waitFor();
      await purchaseTools.locator(":scope > summary").click();
    }
  }
  console.log("AUDIT_ERP_CATALOG_LIST_FIRST_PASS");

  // Append operational fixtures only after unrelated finance and fiscal assertions.
  const day=new Date(Date.now()-86400000).toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"});
  for(let index=1;index<=15;index++)orders.push({...orders[1],id:"#OS-ATRASO-"+String(index).padStart(2,"0"),client:"CLIENTE COM NOME COMPLETO FICTÍCIO "+index,date:day,status:"Em andamento",tech:"TÉCNICO FICTÍCIO"});
  const weekStart=new Date(day+"T12:00:00Z");
  weekStart.setUTCDate(weekStart.getUTCDate()-((weekStart.getUTCDay()+6)%7));
  const weekendIds=["#OS-SABADO-FICTICIA","#OS-DOMINGO-FICTICIA"];
  for(const [index,id] of weekendIds.entries()){
    const date=new Date(weekStart);date.setUTCDate(date.getUTCDate()+5+index);
    orders.push({id,client:"CLIENTE FICTÍCIO FIM DE SEMANA",service:"Higienização",tech:"TÉCNICO FICTÍCIO",address:"Rua de Teste, 12",date:date.toISOString().slice(0,10),time:"10:00",status:"Agendada"});
  }
  await page.goto(base+"/?tab=agenda");
  const reference=page.getByLabel("Data de referência",{exact:true});
  await reference.waitFor({state:"visible"});
  await reference.fill(day.split("-").reverse().join("/"));
  assert.equal(await reference.inputValue(),day.split("-").reverse().join("/"));
  assert.equal(await reference.getAttribute("type"),"text");
  await page.getByRole("button",{name:"Semana",exact:true}).click();
  const week=page.locator('[data-agenda-week-grid="true"]');
  await week.waitFor();
  assert.equal(await week.locator(":scope > section").count(),7);
  const delayed=week.getByRole("button",{name:/Abrir #OS-ATRASO-01/});
  await delayed.waitFor();
  assert.match(await delayed.innerText(),/Em andamento.*Atrasada/s);
  assert.ok(await week.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  for(const width of [1280,1366]){
    await page.setViewportSize({width,height:900});
    const geometry=await week.evaluate(el=>{
      const box=el.getBoundingClientRect(),wrapper=el.parentElement;
      return {columns:getComputedStyle(el).gridTemplateColumns.split(" ").length,
        fits:wrapper.scrollWidth<=wrapper.clientWidth+1&&el.scrollWidth<=el.clientWidth+1,
        days:[...el.children].map(day=>{const r=day.getBoundingClientRect();return {top:r.top,left:r.left,right:r.right,contained:r.left>=box.left-1&&r.right<=box.right+1&&r.right<=innerWidth+1}})};
    });
    assert.equal(geometry.columns,7);
    assert.ok(geometry.fits,"Semana não pode exigir rolagem horizontal em desktop");
    assert.ok(geometry.days.every(day=>day.contained&&Math.abs(day.top-geometry.days[0].top)<1),"Os sete dias devem caber na mesma linha");
    for(const [index,id] of weekendIds.entries()){
      const event=week.locator(":scope > section").nth(5+index).getByRole("button",{name:new RegExp("Abrir "+id)});
      await event.waitFor({state:"visible"});
      assert.match(await event.innerText(),/10:00/);
      assert.match(await event.innerText(),/CLIENTE FICTÍCIO FIM DE SEMANA/);
      assert.match(await event.innerText(),/Agendada|Agendado/);
    }
    assert.equal(await page.locator('[data-agenda-period="Semana"]').evaluate(el=>getComputedStyle(el).textTransform),"none");
  }
  await page.setViewportSize({width:390,height:844});
  assert.equal(await week.locator(":scope > section").count(),7);
  assert.ok(await week.evaluate(el=>el.scrollWidth<=el.clientWidth+1),"Semana móvel continua adaptativa");
  await page.setViewportSize({width:1366,height:900});
  orders.splice(orders.findIndex(order=>order.id===weekendIds[0]),2);
  console.log("AUDIT_AGENDA_WEEK_BR_PASS");
  await navigate("Central de pendências");
  const pagination=page.locator(".operations-pagination");
  await pagination.waitFor();
  assert.equal(await page.locator(".operation-action").count(),12);
  const first=await page.locator(".operation-action").first().innerText();
  await pagination.getByRole("button",{name:"Próxima",exact:true}).click();
  assert.notEqual(await page.locator(".operation-action").first().innerText(),first);
  assert.ok((await page.locator(".operation-action").count())<=12);
  console.log("AUDIT_PENDING_PAGINATION_PASS");
  await navigate("Ordens de serviço");
  await page.getByRole("navigation",{name:"Situação das ordens de serviço"}).getByRole("button",{name:/Atrasadas/}).click();
  const overdueReview=page.locator(".overdue-review");await overdueReview.waitFor();
  const reviewRow=overdueReview.getByRole("checkbox",{name:"Selecionar #OS-ATRASADA-REVISAR",exact:true});
  const executionRow=overdueReview.getByRole("checkbox",{name:"Selecionar #OS-ATRASADA-CHECKIN",exact:true});
  assert.equal(await executionRow.isEnabled(),false,"Com check-in exige revisão individual");
  await reviewRow.check();
  const confirmWait=overdueReview.getByRole("button",{name:"Confirmar aguardando retorno",exact:true});
  assert.equal(await confirmWait.isEnabled(),false);
  await overdueReview.getByLabel("Motivo real da espera").fill("Cliente pediu retorno para confirmar a visita.");
  await overdueReview.getByRole("checkbox",{name:/Conferi cada OS selecionada/}).check();
  assert.equal(await confirmWait.isEnabled(),true);
  await overdueReview.getByLabel("Motivo real da espera").fill("Outro motivo confirmado com cliente.");
  assert.equal(await confirmWait.isEnabled(),false,"Editar motivo invalida confirmação anterior");
  await overdueReview.getByRole("button",{name:/Limpar seleção/}).click();
  assert.equal(await confirmWait.count(),0);
  await overdueReview.getByRole("button",{name:"Abrir OS #OS-ATRASADA-CHECKIN",exact:true}).waitFor();
  console.log("AUDIT_OVERDUE_REVIEW_SUPERVISED_PASS");
  const compactService="Instalação fictícia com descrição longa para verificar redução visual e expansão acessível. "+("Conferir infraestrutura, tubulação e equipamentos do ambiente. ".repeat(10));
  orders.push({id:"#OS-LAYOUT-FICTICIA",client:customer.name,customerId:customer.id,unit:"UNIDADE FICTÍCIA",service:compactService,tech:"TÉCNICO FICTÍCIO",date:"2099-12-30",time:"09:00",status:"Agendada",total:700});
  await page.reload();await navigate("Ordens de serviço");
  const osDirectory=page.locator(".os-desktop-list");
  const compactRow=osDirectory.getByRole("row").filter({hasText:"#OS-LAYOUT-FICTICIA"});await compactRow.waitFor();
  assert.equal(await page.getByRole("combobox",{name:"Exibir ordens",exact:true}).count(),0);
  assert.equal(await osDirectory.getByRole("columnheader",{name:"VALOR REGISTRADO",exact:true}).count(),1);
  assert.match(await compactRow.locator(".os-list-amount").innerText(),/700,00/);
  const toggleDescription=compactRow.locator("[data-os-service-description]");
  for(const width of [1280,1366]){
   await page.setViewportSize({width,height:768});
   assert.equal(await toggleDescription.getAttribute("aria-expanded"),"false");
   assert.equal(await toggleDescription.locator("span").evaluate(el=>getComputedStyle(el).webkitLineClamp),"2");
   const folded=await toggleDescription.boundingBox();
   await toggleDescription.click();assert.equal(await toggleDescription.getAttribute("aria-expanded"),"true");
   const unfolded=await toggleDescription.boundingBox();assert.ok(unfolded.height>folded.height+15,"Descrição deve expandir sem abrir OS");
   await toggleDescription.click();assert.equal(await toggleDescription.getAttribute("aria-expanded"),"false");
   assert.ok(await osDirectory.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1));
  }
  await page.setViewportSize({width:390,height:844});
  const compactMobile=page.getByRole("list",{name:"Lista de ordens de serviço",exact:true}).locator("li").filter({hasText:"#OS-LAYOUT-FICTICIA"});await compactMobile.waitFor();
  assert.match(await compactMobile.locator(".os-list-amount").innerText(),/700,00/);
  assert.equal(await compactMobile.locator(".os-mobile-service").evaluate(el=>getComputedStyle(el).webkitLineClamp),"2");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  await page.setViewportSize({width:1366,height:900});
  console.log("AUDIT_COMPACT_OS_DIRECTORY_PASS");

  const optionSaved={id:"ORC-OPCOES-FIXTURE",name:"Comparação fictícia guardada",client:customer.name,customerId:customer.id,status:"Em elaboração",endDate:"2099-12-31",budgetPriceTable:"Padrão",paymentMethod:"PIX",value:100,purchaseItems:[{id:"I-RESTORE",description:"Serviço fictício",quantity:1,unitValue:100,kind:"Serviço"}]};
  const restoreScope=JSON.stringify([optionSaved.customerId,"",optionSaved.paymentMethod,optionSaved.budgetPriceTable,optionSaved.endDate]);
  const makeOption=(tier,price)=>{const items=optionSaved.purchaseItems.map(item=>({...item,unitValue:price}));return {tier,scope:restoreScope,description:"Fictício",items,discount:0,surcharge:0,subtotal:price,total:price,fingerprint:JSON.stringify([restoreScope,items.map(item=>[item.id,item.productId,item.description,item.quantity,item.unitValue,item.discountPercent??0,item.kind,item.unitOfMeasure]),0,0])};};
  optionSaved.quoteOptionsDraft={version:1,scope:restoreScope,options:[makeOption("bom",100),makeOption("melhor",150)]};
  modules.Orçamentos.push(optionSaved);
  await page.reload();await navigate("Orçamentos");
  const persisted=page.locator("#budget-record-ORC-OPCOES-FIXTURE");
  await persisted.getByText("Alternativas em rascunho",{exact:true}).waitFor();
  assert.equal(await persisted.getByRole("button",{name:"Link de aprovação",exact:true}).isEnabled(),false);
  assert.equal(await persisted.getByRole("button",{name:"Converter em OS",exact:true}).isEnabled(),false);
  await persisted.getByRole("button",{name:"Conferir alternativas salvas",exact:true}).click();
  await persisted.getByText("Há alternativas que precisam de revisão.",{exact:true}).waitFor();
  await persisted.getByText(/Melhor:.*150,00.*sem custo/).waitFor();
  assert.equal(await persisted.getByRole("button",{name:"Link de aprovação",exact:true}).isEnabled(),false);
  assert.equal(await persisted.getByRole("button",{name:"Converter em OS",exact:true}).isEnabled(),false);
  console.log("AUDIT_BUDGET_OPTION_OFFER_READINESS_PASS");
  assert.equal(await persisted.getByRole("button",{name:"Liberar versão internamente",exact:true}).count(),0);
  optionFixtureReady=true;
  await persisted.getByRole("button",{name:"Conferir alternativas salvas",exact:true}).click();
  const releaseButton=persisted.getByRole("button",{name:"Liberar versão internamente",exact:true});await releaseButton.waitFor();
  assert.equal(await releaseButton.isEnabled(),false);
  await persisted.getByRole("checkbox",{name:/Confirmo esta versão/}).check();
  await releaseButton.click();
  await persisted.getByText("Versão liberada internamente",{exact:true}).waitFor();
  assert.equal(await persisted.getByRole("button",{name:"Converter em OS",exact:true}).isEnabled(),false);
  assert.equal(await persisted.getByRole("button",{name:"Link de aprovação",exact:true}).isEnabled(),false);
  await persisted.getByRole("checkbox",{name:/Confirmo esta versão/}).check();
  await persisted.getByRole("button",{name:"Revogar liberação interna",exact:true}).click();
  await persisted.getByText("Liberação revogada",{exact:true}).waitFor();
  const revokedPage=await context.newPage();await revokedPage.goto(base+"/orcamento/opcoes/"+"a".repeat(32));
  await revokedPage.getByRole("alert").waitFor();assert.equal(await revokedPage.getByRole("button",{name:"Aprovar alternativa",exact:true}).count(),0);await revokedPage.close();
  await persisted.getByRole("checkbox",{name:/Confirmo esta versão/}).check();
  await persisted.getByRole("button",{name:"Liberar versão internamente",exact:true}).click();
  await persisted.getByText("Versão liberada internamente",{exact:true}).waitFor();
  console.log("AUDIT_BUDGET_OPTION_RELEASE_INTERNAL_PASS");
  const optionLink=persisted.getByRole("button",{name:"Criar ou consultar link das alternativas",exact:true});
  assert.equal(await optionLink.isEnabled(),false);
  await persisted.getByRole("checkbox",{name:/Confirmo esta versão/}).check();
  await optionLink.click();
  const linkField=persisted.getByRole("textbox",{name:"Link das alternativas"});await linkField.waitFor();
  const publicPage=await context.newPage();await publicPage.setViewportSize({width:390,height:844});
  await publicPage.goto(await linkField.inputValue());
  const approve=publicPage.getByRole("button",{name:"Aprovar alternativa",exact:true});
  await approve.waitFor();assert.equal(await approve.isEnabled(),false);
  assert.equal(await publicPage.locator('input[type="radio"]:checked').count(),0);
  await publicPage.getByRole("textbox",{name:"Seu nome"}).fill("Cliente fictício");
  await publicPage.getByRole("radio",{name:"Melhor",exact:true}).check();
  assert.equal(await approve.isEnabled(),false);
  await publicPage.getByRole("checkbox",{name:/Li os valores/}).check();
  assert.equal(await approve.isEnabled(),true);
  assert.equal(await publicPage.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
  await approve.click();await publicPage.getByText(/Alternativa Melhor aprovada:/).waitFor();
  assert.equal(await publicPage.getByRole("button",{name:"Aprovar alternativa",exact:true}).count(),0);
  await publicPage.close();
  const importPage=await context.newPage();await importPage.goto(page.url());
  const importRow=importPage.locator("#budget-record-ORC-OPCOES-FIXTURE");
  await importRow.getByRole("button",{name:"Conferir alternativas salvas",exact:true}).click();
  await importRow.getByText("Versão liberada internamente",{exact:true}).waitFor();
  await importRow.getByText(/Resposta registrada: a liberação não pode ser revogada/).waitFor();
  assert.equal(await importRow.getByRole("button",{name:"Revogar liberação interna",exact:true}).count(),0);
  await importRow.getByRole("checkbox",{name:/Confirmo esta versão/}).check();
  await importRow.getByRole("button",{name:"Criar ou consultar link das alternativas",exact:true}).click();
  const importBtn=importRow.getByRole("button",{name:"Registrar alternativa aprovada no ERP",exact:true});await importBtn.waitFor();
  assert.equal(await importBtn.isEnabled(),false);
  await importRow.getByRole("checkbox",{name:/Confirmo a alternativa escolhida/}).check();
  await importBtn.click();
  await importRow.getByText(/Aceite importado. Atualize a lista/).waitFor();
  await importPage.close();console.log("AUDIT_BUDGET_OPTION_IMPORT_REVIEW_PASS");
  // Old tab has the pre-answer state; server refuses late revocation.
  await persisted.getByRole("checkbox",{name:/Confirmo esta versão/}).check();
  await persisted.getByRole("button",{name:"Revogar liberação interna",exact:true}).click();
  await persisted.getByRole("alert").filter({hasText:/já recebeu resposta/}).waitFor();
  await persisted.getByRole("button",{name:"Conferir alternativas salvas",exact:true}).click();
  await persisted.getByText(/Resposta registrada: a liberação não pode ser revogada/).waitFor();
  assert.equal(await persisted.getByRole("button",{name:"Revogar liberação interna",exact:true}).count(),0);
  console.log("AUDIT_BUDGET_OPTION_MASTER_RESPONSE_LOCK_PASS");
  console.log("AUDIT_BUDGET_OPTION_PUBLIC_CHOICE_PASS");

  await persisted.getByRole("button",{name:"Alterar",exact:true}).click();
  const restoredOptions=page.locator(".budget-options-review");await restoredOptions.locator("summary").click();
  await restoredOptions.locator("[data-tier=melhor]").getByText(/150,00/).waitFor();
  assert.equal(await page.getByRole("button",{name:"Finalizar orçamento",exact:true}).isEnabled(),false);
  await restoredOptions.getByRole("button",{name:"Descartar comparação",exact:true}).click();
  assert.equal(await page.getByRole("button",{name:"Finalizar orçamento",exact:true}).isEnabled(),false,"O descarte ainda precisa de gravação como rascunho.");
  console.log("AUDIT_BUDGET_OPTION_DRAFT_STORAGE_PASS");


  modules.Orçamentos.push({id:"ORC-ORIGEM-FIXTURE",name:"Orçamento de origem fictícia",client:customer.name,customerId:customer.id,status:"Em elaboração",value:100,createdAt:"2027-01-01T12:00:00Z",crmLeadKey:"a".repeat(64),crmContactKey:"b".repeat(64),crmSourceEventId:"fixture-origin-event",crmOriginChannel:"2",crmOriginAccount:"5511912345670",crmOriginInstance:"fixture",crmAcquisitionSource:"Não informada"});
  await page.setViewportSize({width:1366,height:900});await page.reload();
  // Reload keeps the verified Orçamentos route. Do not reopen the mobile navigation drawer.
  await page.getByRole("heading",{name:"Orçamentos salvos",exact:true}).waitFor();
  await page.setViewportSize({width:390,height:844});
  // Details exposes its summary; scope by the exact accessible label without relying on its platform role.
  const sourceDetails=page.locator('details[aria-label="Conferência gerencial de origem"]');
  const sourceReviewTabs=page.getByRole("navigation",{name:"Áreas do orçamento",exact:true});
  assert.equal(await sourceReviewTabs.evaluate(el=>getComputedStyle(el).position),"static","As abas móveis não podem sobrepor a conferência de origem.");
  await sourceDetails.locator("summary").click();
  const sourcePick=sourceDetails.getByRole("combobox",{name:"Orçamento a conferir",exact:true});await sourcePick.waitFor();
  await sourcePick.selectOption("ORC-ORIGEM-FIXTURE");
  const acquisitionReview=sourceDetails.getByRole("region",{name:"Revisar origem do orçamento"});
  await acquisitionReview.getByRole("combobox",{name:"Origem confirmada"}).selectOption("Instagram");
  await acquisitionReview.getByRole("combobox",{name:"Evidência conferida"}).selectOption("Declaração do cliente");
  await acquisitionReview.getByRole("textbox",{name:"Justificativa interna"}).fill("Cliente confirmou a origem da solicitação.");
  const acquisitionSubmit=acquisitionReview.getByRole("button",{name:"Registrar origem conferida",exact:true});assert.equal(await acquisitionSubmit.isEnabled(),false);
  for(const width of [320,390,1366]){await page.setViewportSize({width,height:900});assert.ok(await sourceDetails.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1));}
  await page.setViewportSize({width:390,height:844});
  await acquisitionReview.getByRole("checkbox",{name:/Conferi a evidência/}).check();assert.equal(await acquisitionSubmit.isEnabled(),true);
  await acquisitionSubmit.click();await sourceDetails.getByText(/Origem do orçamento conferida e registrada/).waitFor();
  assert.equal(sourceFixtureWrites.length,1);assert.equal(modules.Orçamentos.find(q=>q.id==="ORC-ORIGEM-FIXTURE").crmAcquisitionSource,"Instagram");console.log("AUDIT_CRM_MANAGED_SOURCE_REVIEW_PASS");
  const costPanel=page.locator('details[aria-label="Custos gerenciais por canal"]');await costPanel.locator("summary").click();
  await costPanel.getByLabel("Mês de referência").fill("2026-12");
  await costPanel.getByText("CAC indisponível:",{exact:false}).waitFor();
  await costPanel.getByLabel("Canal de aquisição").selectOption("Instagram");
  const costForm=costPanel.getByRole("region",{name:"Registrar custo conferido"});
  await costForm.getByLabel("Total conferido (R$)").fill("125,00");
  await costForm.getByLabel("Comprovante conferido").selectOption("Extrato de campanha conferido");
  await costForm.getByLabel("Referência de conferência").fill("CAMP-FICTICIO");
  await costForm.getByLabel("Motivo do registro ou revisão").fill("Valor do extrato fictício conferido.");
  const saveCost=costForm.getByRole("button",{name:"Salvar custo gerencial"});assert.equal(await saveCost.isEnabled(),false);
  for(const width of [320,390,1366]){await page.setViewportSize({width,height:900});assert.ok(await costPanel.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1));}
  await page.setViewportSize({width:390,height:844});
  await costForm.getByRole("checkbox").check();await saveCost.click();await costPanel.getByText(/Custo gerencial registrado/).waitFor();
  assert.equal(costFixtureWrites.length,1);assert.equal(modules["Custos gerenciais de aquisição"][0].amountCents,12500);
  console.log("AUDIT_CRM_ACQUISITION_COST_PASS");
  assert.ok(!mutations.includes("/api/state"),"Fixture tentou persistir dados");
 }catch(error){await page.screenshot({path:"/tmp/proar-layout-fixtures/audit-secondary-failure.png"});console.error("AUDIT_SECONDARY_FAILURE",(await page.locator("body").innerText()).slice(0,2500));throw error;}
 await context.close();
}finally{await browser.close();}
