// Real compiled app; synthetic data only. All calls outside localhost and all writes blocked.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
const base="http://127.0.0.1:3107";
const company={id:"audit-fixture",legalName:"Empresa fictícia",tradeName:"Auditoria fictícia",cnpj:"12345678000190",city:"Exemplo",state:"SP",phone:"1721222806",email:"",address:"",logo:"/proar-logo.png",status:"Ativa",createdAt:"2026-12-28"};
const customer={id:"CLI-FISCAL",name:"CLIENTE FICTÍCIO",doc:"12345678000190",phone:"1721222806",address:"Rua de Teste, 12",status:"Ativo",personType:"PJ"};
const opaqueCustomerId="CLI-OS-8a272f4a-e121-4d20-af42-f31bb58714bb";
const unlinkedId="e035f924-7758-4c3b-a21a-337a60784493";
const activityCustomer={id:opaqueCustomerId,name:"CLIENTE DA AUDITORIA",status:"Ativo"};
const auditRows=[{id:"AUD-FIXTURE",module:"Clientes",recordId:opaqueCustomerId,action:"Cliente atualizado",reason:`Registro vinculado ${opaqueCustomerId}; revisão ${unlinkedId}`,user:"audit-fixture-user",createdAt:"2026-12-28T12:00:00Z",changes:{customerId:{before:unlinkedId,after:opaqueCustomerId},date:{before:"2026-12-27",after:"2026-12-28"},phone:{before:"",after:"1721222806"}}}];
const auditDay=new Date().toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"});
const orders=[
 {id:"#OS-FISCAL-PENDENTE",client:customer.name,customerId:customer.id,service:"SERVIÇO FICTÍCIO",tech:"TÉCNICO FICTÍCIO",date:"2026-12-28",time:"13:00",status:"Concluída",total:0,catalogItems:[{id:"SRV-FICTICIO",name:"SERVIÇO FICTÍCIO",kind:"Serviço"}]},
 {id:"#OS-FISCAL-CONFIRMADA",client:customer.name,customerId:customer.id,service:"MANUTENÇÃO FICTÍCIA",tech:"TÉCNICO FICTÍCIO",date:"2026-12-28",time:"13:00",status:"Concluída",total:200,catalogItems:[]},
 {id:"#OS-AGENDA-FICTICIA",client:"PREFEITURA FICTÍCIA DE MUNICÍPIO COM NOME EXTENSO",service:"Manutenção preventiva e corretiva de climatização em unidade administrativa",tech:"TÉCNICO FICTÍCIO",date:auditDay,time:"09:00",status:"Agendada",total:0,catalogItems:[]}
];
const modules={"Produtos":[{id:"PROD-FICTICIO",name:"COBRE FICTÍCIO",kind:"Produto",status:"Ativo",stockCurrent:12.5,stockMin:3,unitOfMeasure:"M",date:"2026-12-28"}],"Livro de estoque":[{id:"MOV-FICTICIO",productId:"PROD-FICTICIO",kind:"Entrada",quantity:12.5,createdAt:"2026-12-28T12:00:00Z",destinationType:"Estoque central"}],"Orçamentos":[{id:"ORC-FICTICIO",name:"Proposta fictícia",client:customer.name,customerId:customer.id,status:"Em elaboração",date:"2026-12-28",value:200,purchaseItems:[]}],"Financeiro":[{id:"FIN-FICTICIO",name:"Conta a receber fictícia",serviceOrderId:orders[0].id,transactionType:"Receber",client:customer.name,status:"Em aberto",date:"2026-08-01",value:1349.97},{id:"FIN-PAGAR-FICTICIO",name:"Conta a pagar fictícia",transactionType:"Pagar",status:"Em aberto",value:2453.50,date:"2026-08-01"}],"Serviços":[{id:"SRV-FICTICIO",name:"SERVIÇO FICTÍCIO",kind:"Serviço",status:"Ativo",value:1349.97}], "Fornecedores":[{id:"FOR-FICTICIO",name:"FORNECEDOR FICTÍCIO",doc:"12345678000190",phone:"1732535688",status:"Ativo"}], "Compras":[{id:"COM-FICTICIO",name:"COMPRA FICTÍCIA",client:"FORNECEDOR FICTÍCIO",status:"Aguardando aprovação",date:"2026-12-28",value:0,purchaseItems:[]}],"Funcionários":[{id:"FUN-FICTICIO",name:"TÉCNICO FICTÍCIO",employeeRole:"Técnico de Campo",status:"Em férias"}]};
const config={company:{municipalRegistration:"123",stateRegistration:"123",environment:"Homologação"},nfse:{municipalityCode:"3509502",serviceCode:"01.01"},certificate:{status:"Válido",daysToExpiry:100}};
const auth={authenticated:true,username:"audit-fixture-user",displayName:"Operador fictício",role:"Administrador",permissions:["*"],companyId:company.id,companySlug:"audit-fixture",entitledModules:["Fiscal","Ordens de serviço","Agenda","Clientes","Base Técnica","PMOC e conformidade","Relatórios","Funcionários","Obras","Configurações","Diagnósticos","Licitações","Central de pendências","Painel inicial","Vendas","Atividades","Financeiro","Orçamentos","Estoque","Produtos","Serviços","Compras","Fornecedores","Equipamentos","Integridade do Sistema"]};
const browser=await chromium.launch({headless:true});
await mkdir("/tmp/proar-layout-fixtures",{recursive:true});
try{
 const context=await browser.newContext({viewport:{width:1366,height:900},locale:"en-US",serviceWorkers:"block"});
 await context.addInitScript(company=>{localStorage.setItem("proar-v4-companies",JSON.stringify([company]));localStorage.setItem("proar-v4-active-company",company.id);localStorage.setItem("proar-system-theme","dark");},company);
 let mutations=[];
 await context.route("**/*",async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==base)return route.abort();
  if(!url.pathname.startsWith("/api/"))return route.continue();
  if(req.method()!=="GET"){mutations.push(url.pathname);return route.fulfill({status:403,json:{error:"Fixture: persistência desativada"}});}
  if(url.pathname==="/api/auth")return route.fulfill({json:auth});
  if(url.pathname==="/api/state"&&url.searchParams.get("include")==="audit"){await new Promise(resolve=>setTimeout(resolve,1200));return route.fulfill({json:{state:{moduleRecords:{"Auditoria operacional":auditRows}}}});}
  if(url.pathname==="/api/state")return route.fulfill({json:{state:{_revision:1,customers:[customer,activityCustomer],serviceOrders:orders,moduleRecords:modules}}});
  if(url.pathname==="/api/trial/company")return route.fulfill({json:{company:{id:company.id,legal_name:company.legalName,trade_name:company.tradeName,cnpj:company.cnpj,phone:company.phone,logo_path:company.logo,city:company.city,state:company.state,status:"active"}}});
  if(url.pathname==="/api/automation")return route.fulfill({json:{flows:[],runs:[],summary:{tasks:0,approvals:0,overdue:0,completed:0}}});
  if(url.pathname.startsWith("/api/automation/"))return route.fulfill({status:503,json:{error:"Consulta fictícia indisponível"}});
  if(url.pathname==="/api/licitacoes")return route.fulfill({json:{data:[],source:"Fixture sem resultados",partial:false}});
  if(url.pathname==="/api/licitacoes/cidades")return route.fulfill({json:{data:[]}});
  if(url.pathname==="/api/integrity")return route.fulfill({json:{checkedAt:"2026-12-28T12:00:00Z",revision:1,updatedAt:"2026-12-28T12:00:00Z",source:"snapshot operacional",totals:{critical:0,attention:0,ok:1},findings:[],checks:[{name:"Check fictício",status:"OK",count:0,summary:"Somente fixture"}]}});
  if(url.pathname==="/api/system-health"||url.pathname==="/api/test-lab")return route.fulfill({status:503,json:{error:"Fixture sem integração"}});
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
  const reportStatus=page.locator(".report-filter-bar>label").filter({hasText:"Situação"}).locator("select");
  const reportPayment=page.locator(".report-payment-filter select");
  for(const width of [1280,1366]){
    await page.setViewportSize({width,height:900});
    const a=await reportStatus.boundingBox(),b=await reportPayment.boundingBox();
    assert.ok(Math.abs(a.width-b.width)<=1,"Pagamento e Situação precisam de larguras simétricas");
    const frame=await reportSearch.evaluate(el=>{const r=el.getBoundingClientRect(),input=el.querySelector("input"),i=input.getBoundingClientRect();return {gap:r.right-i.right,border:parseFloat(getComputedStyle(input).borderRightWidth),inside:i.left>=r.left&&i.right<=r.right+1}});
    assert.ok(frame.border===0&&frame.inside&&frame.gap<=14,"Busca de cliente tem borda duplicada ou espaço ocioso: "+JSON.stringify({width,...frame}));
  }
  console.log("AUDIT_REPORT_SYMMETRY_PASS");
  console.log("AUDIT_ERP_REPORT_FILTERS_PASS");
  await navigate("Orçamentos");
  await page.getByRole("heading",{name:"Orçamentos salvos",exact:true}).waitFor();
  const budgetTabs=page.getByRole("navigation",{name:"Áreas do orçamento"});
  assert.equal(await budgetTabs.getByRole("button",{name:/^Orçamentos/}).getAttribute("aria-pressed"),"true");
  const savedBudget=page.locator("#budget-record-ORC-FICTICIO");
  await savedBudget.getByRole("button",{name:"Alterar",exact:true}).click();
  await page.getByRole("heading",{name:"Editar orçamento",exact:true}).waitFor();
  assert.equal(await budgetTabs.getByRole("button",{name:"Novo orçamento",exact:true}).getAttribute("aria-pressed"),"true");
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
  assert.ok(await page.getByRole("row").filter({hasText:"COBRE FICTÍCIO"}).filter({hasText:"28/12/2026"}).getByText("28/12/2026",{exact:true}).isVisible());
  await stockTabs.getByRole("button",{name:"Ferramentas por veículo",exact:true}).click();
  await page.getByText("Cadastrar ferramenta no veículo",{exact:true}).waitFor();
  assert.equal(await stockSection.count(),0);
  await stockTabs.getByRole("button",{name:"Movimentar",exact:true}).click();
  await page.getByRole("heading",{name:"Registrar movimento de estoque",exact:true}).waitFor();
  await stockTabs.getByRole("button",{name:"Consultar saldo",exact:true}).click();
  await page.getByText("Histórico filtrado: COBRE FICTÍCIO",{exact:true}).waitFor();
  const ledgerRow=page.getByRole("row").filter({hasText:"COBRE FICTÍCIO"}).filter({hasText:"28/12/2026"});
  assert.match(await ledgerRow.innerText(),/12,5/);
  console.log("AUDIT_STOCK_QUERY_FIRST_PASS");
  for(const [module,fixture] of [["Produtos","COBRE FICTÍCIO"],["Serviços","SERVIÇO FICTÍCIO"],["Compras","COMPRA FICTÍCIA"]]){
    await page.setViewportSize({width:1366,height:768});
    await navigate(module);
    await page.evaluate(()=>window.scrollTo(0,0));
    const compact=page.locator('.management-module[data-proar-list-first="true"]');
    await compact.waitFor({state:"visible"});
    const list=compact.locator("[data-proar-standard-list=true]");
    const record=list.getByText(fixture,{exact:true}).first();
    await record.waitFor({state:"visible"});
    const bounds=await record.boundingBox();
    const sectionBounds=await compact.evaluate(el=>[...el.children].map(n=>({class:n.className,top:n.getBoundingClientRect().top,height:n.getBoundingClientRect().height})));
    assert.ok(bounds.y+bounds.height<=768,module+" registro ainda não aparece acima da dobra "+JSON.stringify({bounds,sectionBounds}));
    const tools=compact.locator(".catalog-list-tools");
    assert.equal(await tools.getAttribute("open"),null);
    const summary=tools.locator(":scope>summary");
    await summary.click();
    assert.notEqual(await tools.getAttribute("open"),null);
    if(module==="Compras"){
      await tools.getByText("Solicitação",{exact:true}).waitFor({state:"visible"});
      await tools.getByText("Integração",{exact:true}).waitFor({state:"visible"});
      await tools.getByRole("heading",{name:"Recebimento por item — parcial ou total",exact:true}).waitFor({state:"visible"});
    }else{
      await tools.getByText("Rentabilidade do catálogo",{exact:true}).waitFor({state:"visible"});
      await tools.getByText("Inteligência de preços e reajustes",{exact:true}).waitFor({state:"visible"});
      await tools.getByText("Reajuste de preços em lote",{exact:true}).waitFor({state:"visible"});
    }
    await summary.click();
    assert.equal(await tools.getAttribute("open"),null);
    const search=compact.locator(".management-toolbar .list-search input");
    const searchBounds=await search.boundingBox();
    assert.ok(searchBounds.width>=250,"Busca estreita "+module);
    await search.fill("sem correspondência fictícia");
    await record.waitFor({state:"hidden"});
    await search.fill("");
    await record.waitFor({state:"visible"});
    await page.setViewportSize({width:390,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Rolagem horizontal no módulo "+module);
    await summary.scrollIntoViewIfNeeded();
    const touch=await summary.boundingBox();
    assert.ok(touch.height>=44&&touch.x>=0&&touch.x+touch.width<=390,"Controle de análise fora da tela "+module);
    await page.setViewportSize({width:1366,height:900});
    if(module==="Produtos"){
      await compact.getByText("Período, responsável e unidade",{exact:true}).click();
      const from=compact.getByLabel("De",{exact:true}),to=compact.getByLabel("Até",{exact:true});
      await from.fill("28/12/2026");await record.waitFor({state:"visible"});
      assert.equal(await from.inputValue(),"28/12/2026");
      await to.fill("27/12/2026");await compact.getByRole("alert").filter({hasText:"data inicial"}).waitFor();
      await record.waitFor({state:"hidden"});
      await from.fill("31/02/2026");await compact.getByRole("alert").filter({hasText:"Informe datas válidas"}).waitFor();
      await compact.getByRole("button",{name:"Limpar filtros",exact:true}).click();
      assert.equal(await from.inputValue(),"");assert.equal(await to.inputValue(),"");
      await record.waitFor({state:"visible"});
      await compact.getByText("Período, responsável e unidade",{exact:true}).click();
      await list.getByRole("button",{name:"Abrir ficha completa",exact:true}).first().click();
      const detail=page.locator(".entity-detail-layer");
      await detail.getByRole("button",{name:"Estoque",exact:true}).click();
      const stock=detail.locator(".entity-field").filter({hasText:"Estoque atual"});
      assert.match(await stock.innerText(),/12,5/);
      await detail.getByRole("button",{name:"Fechar",exact:true}).click();
      console.log("AUDIT_CATALOG_DATE_AND_QUANTITY_PASS");
    }
    console.log("AUDIT_CATALOG_LIST_FIRST_PASS="+module);
  }


  await navigate("Fornecedores");
  const supplier=page.getByRole("row").filter({hasText:"FORNECEDOR FICTÍCIO"});
  await supplier.getByRole("button",{name:"Abrir ficha completa",exact:true}).click();
  const supplierDetail=page.locator(".entity-detail-layer");
  assert.match(await supplierDetail.innerText(),/12\.345\.678\/0001-90/);
  assert.match(await supplierDetail.innerText(),/\(17\) 3253-5688/);
  await supplierDetail.getByRole("button",{name:"Fechar",exact:true}).click();
  console.log("AUDIT_SUPPLIER_DISPLAY_MASKS_PASS");
  console.log("AUDIT_WORK_REPORT_COUNT_PASS");
  console.log("AUDIT_REPORT_BADGE_PASS");
  await navigate("Funcionários");
  const staff=page.getByRole("row").filter({hasText:"TÉCNICO FICTÍCIO"});
  assert.equal(await staff.locator(".workflow-status").getAttribute("data-proar-tone"),"amber");
  const staffActions=staff.locator(".employee-row-actions");
  const staffBounds=await staffActions.locator(":scope>button").evaluateAll(buttons=>buttons.map(button=>({top:button.getBoundingClientRect().top,bottom:button.getBoundingClientRect().bottom})));
  assert.equal(staffBounds.length,2);
  assert.ok(Math.abs(staffBounds[0].top-staffBounds[1].top)<=1,"Ações do funcionário quebraram a linha");
  await staff.getByRole("button",{name:"Ações de TÉCNICO FICTÍCIO",exact:true}).click();
  const staffMenu=page.getByRole("dialog",{name:"Ações de TÉCNICO FICTÍCIO",exact:true});
  await staffMenu.getByRole("button",{name:"Acompanhamento da jornada",exact:true}).waitFor({state:"visible"});
  await staffMenu.getByRole("button",{name:"Desativar / excluir",exact:true}).waitFor({state:"visible"});
  await staffMenu.getByRole("button",{name:"Fechar ações",exact:true}).click();
  console.log("AUDIT_EMPLOYEE_COMPACT_ACTIONS_PASS");
  await staff.getByRole("button",{name:"Editar ficha",exact:true}).click();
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
  const blockToggle=page.locator(".houses-app .block-toggle").first();
  await blockToggle.waitFor({state:"visible"});
  await readable(".houses-app .block-toggle em");
  const beforeExpanded=await blockToggle.getAttribute("aria-expanded");
  await blockToggle.click();
  assert.notEqual(await blockToggle.getAttribute("aria-expanded"),beforeExpanded);
  await readable(".houses-app .block-toggle em");
  assert.ok(!mutations.includes("/api/public-work-map"),"Abrir quadra não deve gravar dados");
  console.log("AUDIT_WORK_UNITS_CONTRAST_PASS");

  await navigate("Diagnósticos");await readable(".diag-kpis article small");await readable(".diag-kpis article strong");
  console.log("AUDIT_DIAGNOSTICS_PASS");
  assert.equal(await page.locator(".diag-management-grid[data-empty=true]>.module-card").count(),1);
  await navigate("Equipamentos");
  await page.getByText("Nenhum registro em equipamentos",{exact:true}).waitFor();
  assert.equal(await page.locator(".management-empty-state").count(),1);
  await page.locator(".management-empty-state").getByRole("button",{name:"Cadastrar agora",exact:true}).waitFor();
  console.log("AUDIT_COMPACT_EMPTY_STATES_PASS");
  await navigate("Integridade do Sistema");
  const integrity=page.locator(".integrity-kpis");
  await integrity.locator("article").first().waitFor();
  assert.equal(await integrity.locator("article").count(),4);
  for(const width of [1280,1366]){
    await page.setViewportSize({width,height:768});
    const cols=await integrity.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length);
    assert.ok([2,4].includes(cols),"Indicador de integridade órfão");
  }
  console.log("AUDIT_INTEGRITY_BALANCED_PASS");
  await page.setViewportSize({width:1366,height:900});
  await navigate("Agenda");
  const agenda=page.getByRole("region",{name:"Agenda operacional",exact:true});
  await agenda.getByRole("button",{name:"Semana",exact:true}).click();
  const week=agenda.locator("[data-agenda-week-grid=true]");
  await week.waitFor({state:"visible"});
  const appointment=week.getByRole("button",{name:/Abrir #OS-AGENDA-FICTICIA/});
  await appointment.waitFor({state:"visible"});
  assert.equal(await week.locator(":scope>[data-agenda-day]").count(),7);
  for(const width of [1366,768,390]){
    await page.setViewportSize({width,height:844});
    await appointment.scrollIntoViewIfNeeded();
    const dims=await week.evaluate(el=>{const box=el.getBoundingClientRect();return {w:box.width,cols:getComputedStyle(el).gridTemplateColumns.split(" ").length,overflow:el.scrollWidth-el.clientWidth,days:[...el.querySelectorAll(":scope>[data-agenda-day]")].map(day=>{let b=day.getBoundingClientRect();return {l:b.left,r:b.right,w:b.width};})}});
    const expected=dims.w<=460?1:dims.w<=820?2:dims.w<=1240?4:7;
    assert.equal(dims.cols,expected,"Colunas da semana não acompanham a largura "+JSON.stringify(dims));
    assert.ok(dims.overflow<=1&&dims.days.every(d=>d.w>0),"Semana extrapolou a largura "+width);
    const bounds=await appointment.evaluate(el=>{const name=el.querySelector("strong"),r=el.getBoundingClientRect(),n=name.getBoundingClientRect();return {scroll:name.scrollHeight,client:name.clientHeight,w:name.scrollWidth,cw:name.clientWidth,inside:n.left>=r.left&&n.right<=r.right+1}});
    assert.ok(bounds.scroll<=bounds.client+1&&bounds.w<=bounds.cw+1&&bounds.inside,"Nome de cliente cortado "+JSON.stringify(bounds));
  }
  await page.setViewportSize({width:1366,height:900});
  console.log("AUDIT_AGENDA_WEEK_ADAPTIVE_PASS");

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

  await page.setViewportSize({width:1366,height:900});
  const maskedCustomer=page.getByRole("row").filter({hasText:"CLIENTE FICTÍCIO"});
  assert.match(await maskedCustomer.innerText(),/12\.345\.678\/0001-90/);
  assert.match(await maskedCustomer.innerText(),/\(17\) 2122-2806/);
  await maskedCustomer.getByRole("button",{name:/CLIENTE FICTÍCIO/}).first().click();
  const customerPreview=page.getByRole("complementary",{name:"Resumo do cliente"});
  assert.match(await customerPreview.innerText(),/\(17\) 2122-2806/);
  await customerPreview.getByRole("button",{name:"Fechar ficha rápida",exact:true}).click();
  console.log("AUDIT_CUSTOMER_DISPLAY_MASKS_PASS");
  const directorySearch=page.locator(".customer-directory-search .list-search");
  const customerField=await directorySearch.evaluate(el=>{const r=el.getBoundingClientRect(),i=el.querySelector("input"),b=i.getBoundingClientRect();return {width:b.width,border:parseFloat(getComputedStyle(i).borderRightWidth),inside:b.right<=r.right+1}});
  assert.ok(customerField.border===0&&customerField.width>140&&customerField.inside);
  const pageLabel=page.locator(".customer-directory-pagination>label");
  assert.equal(await pageLabel.evaluate(el=>getComputedStyle(el).whiteSpace),"nowrap");
  console.log("AUDIT_CUSTOMER_SEARCH_PAGINATION_PASS");

  await page.getByTestId("customer-new-button").click();
  const customerDialog=page.getByRole("dialog",{name:"Novo cliente",exact:true});
  const mapCard=customerDialog.locator(".address-validation");
  await mapCard.waitFor({state:"visible"});
  await customerDialog.getByLabel("Endereço completo",{exact:true}).fill("Rua fictícia, 10");
  const mapButton=mapCard.getByRole("button",{name:"Validar no mapa",exact:true});
  assert.ok(await mapButton.isEnabled());
  for(const width of [1366,390]){
   await page.setViewportSize({width,height:800});
   await mapCard.evaluate(el=>el.scrollIntoView({block:"center"}));
   await readable(".customer-create-modal .address-validation b");
   await readable(".customer-create-modal .address-validation small");
   await readable(".customer-create-modal .address-validation>button");
   const card=await mapCard.boundingBox(),button=await mapButton.boundingBox();
   assert.ok(card.x>=-1&&card.x+card.width<=width+1);
   assert.ok(button.x>=card.x-1&&button.x+button.width<=card.x+card.width+1);
   assert.ok(button.height>=(width===390?44:40));
  }
  await customerDialog.getByRole("button",{name:"Fechar",exact:true}).click();
  await customerDialog.waitFor({state:"hidden"});
  await page.setViewportSize({width:1366,height:900});
  console.log("AUDIT_CUSTOMER_MAP_CONTRAST_PASS");
  await navigate("Vendas");
  const tile=page.locator(".pdv-catalog>button").filter({hasText:"SERVIÇO FICTÍCIO"}).first();
  await tile.waitFor({state:"visible"});
  await readable(".pdv-catalog .pdv-catalog-meta>strong");
  const grid=page.locator(".pdv-catalog");
  assert.equal(await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length),3);
  const color=await tile.evaluate(el=>getComputedStyle(el).backgroundColor);
  assert.match(color,/rgb\(40, 36, 62\)/);
  console.log("AUDIT_PDV_DARK_PASS");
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
  const activitySearch=page.getByLabel("Buscar ação, registro, usuário ou módulo",{exact:true});
  assert.equal(await activitySearch.getAttribute("placeholder"),"Buscar no histórico");
  const actor=history.locator(".activity-main footer").first();
  const actorGap=await actor.evaluate(el=>el.querySelector("span").getBoundingClientRect().left-el.querySelector("svg").getBoundingClientRect().right);
  assert.ok(actorGap>=0&&actorGap<=10,"Usuário distante do ícone "+actorGap);
  console.log("AUDIT_ACTIVITY_FIELD_AND_ACTOR_PASS");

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
  const cityField=page.getByLabel("Cidade",{exact:true}),addressField=page.getByLabel("Endereço completo",{exact:true});
  const cityBox=await cityField.boundingBox(),addressBox=await addressField.boundingBox();
  assert.ok(addressBox.x+addressBox.width>=cityBox.x+cityBox.width-1,"Endereço não cobre a largura da grade");
  console.log("AUDIT_SETTINGS_ADDRESS_WIDTH_PASS");

  await navigate("Licitações");
  const radar=page.locator(".bidding-restored");
  await radar.getByRole("heading",{name:"Licitações públicas",exact:true}).waitFor();
  const filters=radar.locator("details.procurement-optional-tools").filter({hasText:"Filtros avançados, cidades e buscas salvas"});
  const assistant=radar.locator("details.procurement-optional-tools").filter({hasText:"Assistente e ferramentas de licitações"});
  const coverage=radar.locator("details.procurement-optional-tools").filter({hasText:"Cobertura das fontes"});
  for(const detail of [filters,assistant,coverage])assert.equal(await detail.getAttribute("open"),null);
  await radar.getByText("Oportunidades encontradas",{exact:true}).waitFor({state:"visible"});
  await filters.locator(":scope>summary").click();
  await radar.getByLabel("Municípios na área",{exact:true}).waitFor({state:"visible"});
  await filters.locator(":scope>summary").click();
  await assistant.locator(":scope>summary").click();
  assert.notEqual(await assistant.getAttribute("open"),null);
  await assistant.locator(":scope>summary").click();
  console.log("AUDIT_BIDDING_RADAR_FIRST_PASS");
  await page.goto(base+"/automacoes");
  const areaNav=page.getByRole("navigation",{name:"Áreas de automação ERP"});
  await areaNav.waitFor();
  const monitor=page.getByRole("heading",{name:"Monitoramento por fluxo",exact:true});
  await monitor.waitFor({state:"visible"});
  assert.ok((await monitor.boundingBox()).y<768,"Monitoramento abaixo da primeira tela");
  assert.equal(await areaNav.getByRole("button",{name:"Monitoramento",exact:true}).getAttribute("aria-pressed"),"true");
  await page.getByRole("button",{name:"Novo fluxo",exact:true}).click();
  await page.getByRole("heading",{name:"Criar fluxo",exact:true}).waitFor();
  const draft=page.getByLabel("Nome",{exact:true});
  await draft.fill("Rascunho fictício");
  await areaNav.getByRole("button",{name:"Relatórios e indicadores",exact:true}).click();
  await page.getByRole("heading",{name:"Acompanhamento financeiro",exact:true}).waitFor();
  await areaNav.getByRole("button",{name:"Fluxos internos",exact:true}).click();
  assert.equal(await draft.inputValue(),"Rascunho fictício");
  await areaNav.getByRole("button",{name:"Integridade e prazos",exact:true}).click();
  await page.getByRole("heading",{name:"Vencimentos de documentos e contratos",exact:true}).waitFor();
  await page.getByRole("navigation",{name:"Tipos de automação"}).getByRole("link",{name:/Monitoramento/}).click();
  await monitor.waitFor({state:"visible"});
  for(const width of [320,390,1366]){
    await page.setViewportSize({width,height:768});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Automação ERP excede viewport "+width);
    const b=await areaNav.getByRole("button",{name:"Monitoramento",exact:true}).boundingBox();
    assert.ok(b.x>=0&&b.x+b.width<=width+1&&(width>700||b.height>=44),"Navegação fora da tela "+width);
  }
  console.log("AUDIT_AUTOMATION_MONITOR_FIRST_PASS");
  assert.ok(!mutations.includes("/api/state"),"Fixture tentou persistir dados");
 }catch(error){await page.screenshot({path:"/tmp/proar-layout-fixtures/audit-secondary-failure.png"});console.error("AUDIT_SECONDARY_FAILURE",(await page.locator("body").innerText()).slice(0,2500));throw error;}
 await context.close();
}finally{await browser.close();}
