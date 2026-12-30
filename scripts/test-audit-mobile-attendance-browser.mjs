// Browser regression with fictional customer data. No remote services or writes.
import assert from "node:assert/strict";
import {chromium,expect} from "@playwright/test";
import {mkdir} from "node:fs/promises";
const base="http://127.0.0.1:3107";
const companyId="audit-3-fixture",date=new Date().toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"});
const example={client:"Prefeitura fictícia",unit:"UBS FICTÍCIA",customerHistoryGroup:"1",service:"Manutenção fictícia",tech:"Técnico fictício",date,time:"13:00",address:"Rua Fictícia 50",status:"Agendada",equipmentIds:[],checkInAt:"",fieldVersion:0,diagnosis:"",executedService:"",mobileChecklist:{},evidence:{before:false,after:false,signature:false}};
const orders=[{...example,id:"#OS-TESTE-1"},{...example,id:"#OS-TESTE-2",unit:"GABINETE FICTÍCIO",time:"09:00"},{...example,id:"#OS-TESTE-3",customerHistoryGroup:"2",unit:"UNIDADE NÃO VINCULADA",time:"10:00"}];
const auth={authenticated:true,companyId,username:"fixture",displayName:"Operador fictício",role:"Administrador",permissions:["*"]};
const queue={companyId,actor:{username:"fixture",displayName:"Operador fictício",role:"Administrador",sectors:["Geral"],writeSectors:["Geral"],canWrite:true,admin:true},items:[],hasMore:false,nextOffset:0,history:[{status:"sent",recipient:"FIXTURE NOTURNO",createdAt:"2026-12-30T01:00:00Z"},{status:"sent",recipient:"FIXTURE DIURNO",createdAt:"2026-12-30T14:00:00Z"}],settings:{companyId,revision:1,botEnabled:false,companyName:"EMPRESA FICTÍCIA",greeting:"",quickReplies:[],flows:[{id:"fixture-flow",name:"Fluxo fictício",enabled:true,keywords:["teste"],matchMode:"any",sector:"Todos",response:"Resposta fictícia",targetSector:"Geral",targetStage:"Aguardando cliente",addTags:[]}]}};
const fixtureChat={companyId,channelId:"2",phone:"5511999990001",name:"CLIENTE FICTÍCIO",sector:"Geral",stage:"Em atendimento",assignee:"",revision:1,botPaused:true,optOut:false,requests:[],messages:[{id:"in-previous",direction:"in",text:"Dia anterior fictício",at:new Date(Date.now()-86400000).toISOString(),status:"accepted",origin:{accountNumber:"5511912345670",channel:"2",instance:"fixture"}},{id:"in-fictitious",direction:"in",text:"Mensagem fictícia sem envio",at:new Date().toISOString(),status:"accepted",origin:{accountNumber:"5511912345670",channel:"2",instance:"fixture"}}],updatedAt:new Date().toISOString()};
const mobile={connected:true,stateFound:true,mode:"operational",user:{displayName:"Operador fictício",role:"Administrador",scope:companyId+":fixture",manager:true,canEdit:false,canApprove:false,linkedEmployee:false},orders,summary:{today:3,inProgress:0,pending:3},lastReadAt:new Date().toISOString(),notice:"Fixture local",offlineAccessUntil:Date.now()+3600000};
const browser=await chromium.launch({headless:true});
await mkdir("/tmp/proar-layout-fixtures",{recursive:true});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},locale:"pt-BR",serviceWorkers:"block"});
 await context.addInitScript(()=>{localStorage.setItem("proar-mobile-theme","dark");localStorage.setItem("proar-chatdesk-theme","dark");localStorage.setItem("proar-system-theme","dark");});
 let groupAsk=0, crmAsk=0, crmMode="empty", principalFixture=false, extraQueueFails=false, extraConnectionFails=false, extraAccountChanged=false, extraThreadFails=false, mailConnected=false;
 const plan={id:"fixture-plan",name:"Pesquisa fictícia",segment:"Clínicas odontológicas",city:"Mirassol - SP",radius:60,limit:25,service:"PMOC",email:true,whatsapp:false,draft:"",leads:[],createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),updatedBy:"fixture"};
 let prospectSnapshot={revision:1,plans:[plan,{...plan,id:"fixture-empty-name",name:" "}]},prospectWrites=0,radarCalls=0,flowReads=0;
 const olderChat={...fixtureChat,phone:"5511999990044",name:"CONTATO ANTIGO FICTÍCIO"};
 const principalChat={...fixtureChat,channelId:undefined,phone:"5511999990002",name:"CLIENTE PRINCIPAL FICTÍCIO",messages:fixtureChat.messages.map(m=>({...m,origin:{...m.origin,accountNumber:"5511912345678",channel:"principal"}}))};
 await context.route("**/*",async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==base)return route.abort();
  if(!url.pathname.startsWith("/api/"))return route.continue();
  // Synthetic in-memory planning only; all real writes and all message sends blocked.
  if(url.pathname==="/api/atendimento/prospeccao/pesquisas"&&req.method()==="POST"){
   const body=req.postDataJSON();assert.equal(body.operation,"save");assert.equal(body.revision,prospectSnapshot.revision);assert.ok(body.fields.name.startsWith("Pesquisa de homologação"));
   prospectWrites++;
   if(prospectWrites===1)return route.fulfill({status:503,json:{error:"Falha fictícia de confirmação"}});
   const saved={...body.fields,id:body.id,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),updatedBy:"fixture"};
   prospectSnapshot={revision:prospectSnapshot.revision+1,plans:[saved,...prospectSnapshot.plans.filter(p=>p.id!==saved.id)]};
   return route.fulfill({json:prospectSnapshot});
  }
  if(req.method()!=="GET")return route.fulfill({status:403,json:{error:"Fixture: writes disabled"}});
  if(url.pathname==="/api/mobile/bootstrap")return route.fulfill({json:mobile});
  // An invalid successful response from an auxiliary service must not crash the whole Mobile.
  if(url.pathname==="/api/work-routes")return route.fulfill({json:{}});
  if(url.pathname==="/api/auth")return route.fulfill({json:auth});
  if(url.pathname==="/api/atendimento"){
   if(url.searchParams.get("phone")===principalChat.phone&&principalFixture)return route.fulfill({json:{chat:principalChat}});
   return route.fulfill({json:principalFixture?{...queue,items:[principalChat]}:queue});
  }
  if(url.pathname==="/api/atendimento/pendencias")return route.fulfill({json:{today:date,tomorrow:date,generatedAt:new Date().toISOString(),complete:true,recentConfirmed:true,queue:{waiting:9,unassigned:7,total:23,complete:true},queueScope:{label:"Geral fictício",accountNumber:"5511912345678",channel:"2"},conversations:{total:0,items:[]},quotes:{total:0,items:[]},visits:{total:0,items:[]}}});
  if(url.pathname==="/api/whatsapp/web"){await new Promise(resolve=>setTimeout(resolve,1100));return route.fulfill({json:{configured:false,state:"close"}});}
  if(url.pathname==="/api/whatsapp/web/history")return route.fulfill({json:{items:[]}});
  if(url.pathname==="/api/atendimento/whatsapp-contas")return route.fulfill({json:{accounts:[{channel:"principal",accountNumber:"5511912345678",label:"Geral"},{channel:"2",accountNumber:"5511912345670",label:"Geral secundário fictício",pilotStatus:"server_disabled"}],defaultAccountNumber:"5511912345678"}});
  if(url.pathname==="/api/proar-internal-assistant")return route.fulfill({json:{companyId,username:"fixture"}});
  if(url.pathname==="/api/whatsapp/channels/2"){
   if(url.searchParams.has("profile"))return route.fulfill({json:{profile:{channelId:"2",name:"Geral secundário fictício",department:"Geral",revision:1}}});
   if(url.searchParams.has("connection"))return extraConnectionFails?route.fulfill({status:503,json:{error:"Fixture: conexão indisponível"}}):route.fulfill({json:{configured:true,state:"open",accountNumber:extraAccountChanged?"5511912345677":"5511912345670",verifiedInstance:"fixture"}});
   if(url.searchParams.has("phone"))return extraThreadFails?route.fulfill({status:503,json:{error:"Fixture: conversa indisponível"}}):route.fulfill({json:{chat:url.searchParams.get("phone")===olderChat.phone?olderChat:fixtureChat,canReply:true,canManage:true,canMarkAnswered:true}});
   if(extraQueueFails)return route.fulfill({status:503,json:{error:"Fixture: fila indisponível"}});
   const offset=Number(url.searchParams.get("offset")||0);
   return route.fulfill({json:{items:offset===0?[fixtureChat]:[olderChat],hasMore:offset===0,nextOffset:offset===0?50:51,visibleSectors:["Geral","Financeiro","Técnico","PMOC"]}});
  }
  if(url.pathname==="/api/atendimento/acoes"&&url.searchParams.has("contextPhone"))return route.fulfill({json:{context:{customer:{id:"CLI-UUID-FICTICIO",name:"CLIENTE FICTÍCIO",address:"Rua de Teste"},ambiguous:false,orderCount:0,equipmentCount:0,orders:[],upcoming:[],units:[],equipmentOptions:[],filteredOrderCount:0,equipment:[]}}});
  if(url.pathname==="/api/atendimento/grupos"){
   groupAsk++;
   if(groupAsk===1){await new Promise(resolve=>setTimeout(resolve,13500));try{await route.fulfill({json:{groups:[]}});}catch{};return;}
   return route.fulfill({json:{groups:[{id:"fixture-group",name:"GRUPO FICTÍCIO"}]}});
  }
  if(url.pathname==="/api/atendimento/webmail"){
   const account={id:"abcdefabcdefabcdefabcdef",address:"teste@example.invalid",persistence:"saved"};
   const accounts=mailConnected?[account]:[];
   if(url.searchParams.has("accounts"))return route.fulfill({json:{accounts}});
   if(url.searchParams.has("watch"))return route.fulfill({json:{accounts,markers:accounts.map(a=>({id:a.id,marker:"fixture"})),inbox:{items:[],connected:accounts.length,unavailable:0,state:"ready"}}});
   if(url.searchParams.has("folders"))return route.fulfill({json:{folders:["inbox","sent","drafts","junk"]}});
   if(url.searchParams.has("signature"))return route.fulfill({json:{signature:"Equipe fictícia"}});
   return route.fulfill({json:{connected:mailConnected,accountId:mailConnected?account.id:undefined,accounts,folder:"inbox",validity:"42",messages:[],marker:"fixture",more:false}});
  }
  if(url.pathname==="/api/atendimento/prospeccao/pesquisas")return route.fulfill({json:prospectSnapshot});
  if(url.pathname==="/api/atendimento/prospeccao/cadencias")return route.fulfill({json:{revision:1,mode:"planning-only",cadences:[{id:"00000000-0000-4000-8000-000000000010",name:"Cadência fictícia",status:"rascunho",updatedAt:new Date().toISOString(),steps:[{id:"00000000-0000-4000-8000-000000000011",channel:"email",delayDays:0,title:"Primeiro passo",draft:"Rascunho"}]}]}});
  if(url.pathname==="/api/atendimento/fluxos")return ++flowReads===1?route.fulfill({status:503,json:{error:"Fluxos fictícios indisponíveis"}}):route.fulfill({json:{revision:1,texts:{}}});
  if(url.pathname==="/api/atendimento/prospeccao")return ++radarCalls===1?route.fulfill({status:503,json:{error:"Radar fictício indisponível"}}):route.fulfill({json:{items:[],note:"Pesquisa fictícia concluída"}});
  if(url.pathname==="/api/atendimento/crm"){
   if(url.searchParams.get("report")==="pipeline"){
    const filtered=url.searchParams.get("source")==="Site";
    const searched=url.searchParams.get("search")||"";
    const match=searched==="cliente crm ficticio"||searched==="(11) 99999-0088";
    const recovery=url.searchParams.get("recovery")==="1";
    return route.fulfill({json:{companyId,scope:{channel:"principal",accountNumber:"5511912345678"},summary:recovery?{total:1,active:1,sent:1,completed:0,valueCents:45000,complete:true,visibleChats:4}:{total:searched?(match?1:0):filtered?3:43,active:searched?(match?1:0):filtered?2:35,sent:searched?0:1,completed:searched?0:1,valueCents:searched?0:123456,complete:!filtered,visibleChats:41}}});
   }
   crmAsk++;
   if(crmAsk===1){await new Promise(resolve=>setTimeout(resolve,9300));try{await route.fulfill({json:{companyId,reportAllowed:false,items:[],capabilities:{draft:false,convert:false,source:false},hasMore:false,nextOffset:0}});}catch{};return;}
   if(crmMode==="unavailable")return route.fulfill({status:503,json:{error:"Fila comercial indisponível."}});
   if(crmMode==="denied")return route.fulfill({status:403,contentType:"text/html",body:"Sessão expirada"});
   if(crmMode==="invalid")return route.fulfill({json:{companyId,items:null,capabilities:{draft:true,convert:true,source:true},hasMore:false,nextOffset:0}});
   const lead={key:"fixture-crm",phone:"5511999990088",customerName:"CLIENTE CRM FICTÍCIO",service:"Instalação",stage:"qualified",source:"Site",originVerified:true,canDraft:true};
   const layoutRecords=[{...lead,customerName:"Cliente de exemplo com nome comprido",leadScore:65,accountLabel:"Geral"},
    {...lead,key:"fixture-crm-4",phone:"5511999990085",customerName:"Cliente sem retorno habilitado",stage:"sent",value:900,leadScore:99,followUpOverdue:true,canDraft:false},
    {...lead,key:"fixture-crm-2",phone:"5511999990087",customerName:"Segundo cliente exemplo",stage:"sent",budgetId:"ORC-TESTE",value:450,leadScore:20,followUpOverdue:true,followUpHours:24,canDraft:false},
    {...lead,key:"fixture-crm-3",phone:"5511999990086",customerName:"Terceiro cliente exemplo",stage:"converted",evidenceStage:"completed",orderId:"OS-TESTE",canDraft:false}];
   return route.fulfill({json:{companyId,reportAllowed:false,items:crmMode==="record"?[lead]:crmMode==="layout"?layoutRecords:[],capabilities:{draft:crmMode==="record"||crmMode==="layout",convert:false,source:crmMode==="record"||crmMode==="layout"},hasMore:false,nextOffset:0}});

  }
  if(url.pathname==="/api/atendimento/ia-homologacao")return route.fulfill({json:{rows:[{id:"SRV-TESTE",name:"Serviço fictício",active:true,price:180,selectable:true,bookingReady:false,duration:null,blockReason:null}]}});
  // Unknown endpoints are unavailable, not a successful response with an invalid schema.
  return route.fulfill({status:503,json:{error:"Fixture: integration unavailable"}});
 });
 const page=await context.newPage();
 page.on("pageerror",error=>console.error("AUDIT_BROWSER_PAGE_ERROR",error.stack||error.message));
 async function readable(loc,minimum=4.5){
  const ratio=await loc.evaluate(el=>{
   const cvs=document.createElement("canvas");cvs.width=cvs.height=1;const ctx=cvs.getContext("2d");
   const rgba=c=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=c;ctx.fillRect(0,0,1,1);return Array.from(ctx.getImageData(0,0,1,1).data)};
   const fg=rgba(getComputedStyle(el).color);
   let n=el,bg;while(n){const c=rgba(getComputedStyle(n).backgroundColor);if(c[3]>240){bg=c;break;}n=n.parentElement;}
   const lum=c=>c.slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0);
   return bg?(Math.max(lum(fg),lum(bg))+.05)/(Math.min(lum(fg),lum(bg))+.05):0;
  });assert.ok(ratio>=minimum,"Contraste insuficiente: "+ratio);
 }

 async function assertAllQuickFilters(strip){
   const layout=await strip.evaluate(el=>{
     const box=el.getBoundingClientRect(),buttons=[...el.querySelectorAll("button")];
     return {cols:getComputedStyle(el).gridTemplateColumns.split(" ").length,overflow:el.scrollWidth-el.clientWidth,buttons:buttons.map(button=>{
       const r=button.getBoundingClientRect();
       return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,clipped:button.scrollWidth-button.clientWidth,min: r.height,children:[...button.children].map(c=>({left:c.getBoundingClientRect().left,right:c.getBoundingClientRect().right,scroll:c.scrollWidth-c.clientWidth}))};
     }),box:{left:box.left,right:box.right}};
   });
   assert.equal(layout.cols,5,"Os cinco filtros precisam ocupar uma linha");
   assert.equal(layout.buttons.length,5);
   assert.ok(layout.overflow<=1, "A fila não pode cortar filtros "+JSON.stringify(layout));
   assert.ok(layout.buttons.every(b=>b.left>=layout.box.left-1&&b.right<=layout.box.right+1&&Math.abs(b.top-layout.buttons[0].top)<3&&b.min>=44&&b.clipped<=1&&b.children.every(c=>c.left>=b.left-1&&c.right<=b.right+1&&c.scroll<=1)), "Filtro cortado "+JSON.stringify(layout));
 }
 try{
  await page.goto(base+"/mobile");
  await page.getByRole("navigation",{name:"Navegação ProAR Mobile"}).getByRole("button",{name:"Agenda",exact:true}).click();
  const card=page.getByRole("button",{name:/Consultar #OS-TESTE-1/});
  await card.waitFor();
  assert.equal(await page.getByRole("textbox",{name:"Selecionar data",exact:true}).inputValue(),date.split("-").reverse().join("/"));
  console.log("AUDIT_MOBILE_AGENDA_LOCALE_PASS");
  await card.waitFor();assert.match(await card.innerText(),/UBS FICTÍCIA.*Técnico fictício/s);
  assert.equal(await card.locator("[data-proar-field-state]").getAttribute("data-proar-tone"),"emerald");
  await page.getByRole("button",{name:"Semana",exact:true}).click();
  assert.equal(await page.getByRole("button",{name:"Semana",exact:true}).getAttribute("aria-pressed"),"true");
  await page.getByRole("button",{name:"Dia",exact:true}).click();await card.click();
  await page.getByRole("heading",{name:"#OS-TESTE-1"}).waitFor();
  const unit=page.getByText("UBS FICTÍCIA",{exact:true}).first();assert.ok(await unit.isVisible());await readable(unit);
  await page.getByText("Últimos atendimentos deste cliente (1)",{exact:true}).click();
  assert.equal(await page.getByRole("button",{name:/#OS-TESTE-2/}).count(),1);
  assert.equal(await page.getByRole("button",{name:/#OS-TESTE-3/}).count(),0);
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);assert.equal(overflow,false);
  console.log("AUDIT_MOBILE_UNIT_HISTORY_PASS");
  await page.setViewportSize({width:1366,height:900});
  await page.goto(base+"/atendimento");
  const empty=page.getByText("Sua fila está organizada",{exact:true});await empty.waitFor({timeout:15000});await readable(empty);
  const overview=page.locator('[aria-label="Resumo dos atendimentos carregados"]');
  await overview.waitFor({state:"visible"});
  assert.equal(await overview.locator("article").count(),4);
  const overviewCols=await overview.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length);
  assert.ok([2,4].includes(overviewCols),"Indicador isolado no resumo de atendimento");
  console.log("AUDIT_INBOX_SUMMARY_BALANCED_PASS");
  const setup=page.getByRole("complementary",{name:"Caixa de entrada"}).getByRole("button",{name:"Configurar WhatsApp"});await readable(setup);
  await page.getByRole("button",{name:"Ações no sistema",exact:true}).click();
  await page.getByRole("heading",{name:"Ações no sistema",level:1}).waitFor();
  await readable(page.getByText("AÇÕES REAIS NO PROAR",{exact:true}));await readable(page.getByText("CATÁLOGO REAL • TABELA PADRÃO",{exact:true}));
  console.log("AUDIT_ATTENDANCE_CONTRAST_PASS");
  await page.getByRole("button",{name:"Prospecção IA",exact:true}).click();
  const researchTab=page.getByRole("tab",{name:"Pesquisas",exact:true});
  await researchTab.waitFor();assert.equal(await researchTab.getAttribute("aria-selected"),"true");
  const researchPanel=page.getByRole("tabpanel",{name:"Pesquisas",exact:true});
  await researchPanel.getByText("Pesquisas salvas 1",{exact:true}).waitFor();
  await researchPanel.getByText(/registro\(s\) sem nome/).waitFor();
  assert.ok(await researchPanel.locator("details:visible > summary").evaluateAll(els=>els.every(el=>Boolean(el.textContent.trim()))),"A biblioteca não pode renderizar acordeão sem título");
  await page.getByRole("tab",{name:"Radar comercial",exact:true}).click();
  const radarPanel=page.getByRole("tabpanel",{name:"Radar comercial",exact:true});
  await radarPanel.getByRole("heading",{name:"Radar comercial",exact:true}).waitFor();
  assert.equal(await researchPanel.isVisible(),false);
  assert.equal(await page.getByRole("tab",{name:"Radar comercial",exact:true}).getAttribute("aria-selected"),"true");
  await researchTab.click();assert.ok(await researchPanel.isVisible());
  console.log("AUDIT_PROSPECT_ACTIVE_TAB_PASS");
  const portfolioHeader=researchPanel.locator("summary").filter({hasText:/Carteira consolidada/}).first();
  await portfolioHeader.waitFor();
  const portfolioLayout=await portfolioHeader.evaluate(el=>{const [title,count]=el.children,a=title.getBoundingClientRect(),b=count.getBoundingClientRect();return {display:getComputedStyle(el).display,gap:b.left-a.right,center:Math.abs((a.top+a.bottom-b.top-b.bottom)/2),icons:[...title.querySelectorAll("svg")].map(icon=>icon.getBoundingClientRect().top)}});
  assert.equal(portfolioLayout.display,"flex");assert.ok(portfolioLayout.center<=4&&portfolioLayout.gap>=0&&Math.abs(portfolioLayout.icons[0]-portfolioLayout.icons[1])<=3,"Carteira quebrou em linhas "+JSON.stringify(portfolioLayout));
  console.log("AUDIT_PROSPECT_PORTFOLIO_SUMMARY_LINE_PASS");

  const saveWorkbench=page.getByRole("region",{name:"Salvar pesquisa atual",exact:true});
  await saveWorkbench.waitFor({state:"visible"});
  const researchName=saveWorkbench.getByLabel("Nome da pesquisa",{exact:true});
  await researchName.fill("Pesquisa de homologação");
  await page.getByRole("tab",{name:"Radar comercial",exact:true}).click();
  assert.ok(await saveWorkbench.isVisible());
  await radarPanel.getByRole("button",{name:"Buscar empresas",exact:true}).click();
  await page.getByText("Radar fictício indisponível",{exact:true}).waitFor();
  await radarPanel.getByRole("button",{name:"Buscar empresas",exact:true}).click();
  await page.getByText(/Consulta concluída. Revise os resultados/).waitFor();
  await page.getByRole("tab",{name:"Empresas",exact:true}).click();
  assert.ok(await saveWorkbench.isVisible());
  await page.getByRole("tab",{name:"Abordagem",exact:true}).click();
  const approach=page.getByRole("tabpanel",{name:"Abordagem",exact:true});
  await approach.getByLabel("Mensagem",{exact:true}).fill("Rascunho fictício sem envio.");
  const saveResearch=saveWorkbench.getByRole("button",{name:"Salvar pesquisa",exact:true});
  await saveResearch.click();
  await saveWorkbench.getByText(/Não foi possível confirmar a operação/).waitFor();
  assert.ok(await saveResearch.isDisabled());
  assert.equal(await researchName.inputValue(),"Pesquisa de homologação");
  assert.equal(await approach.getByLabel("Mensagem",{exact:true}).inputValue(),"Rascunho fictício sem envio.");
  await saveWorkbench.getByRole("button",{name:"Atualizar",exact:true}).click();
  await saveWorkbench.getByText(/Pesquisa não encontrada na última revisão/).waitFor();
  await saveResearch.click();
  await saveWorkbench.getByText(/Pesquisa salva no cadastro da empresa/).waitFor();
  assert.equal(prospectWrites,2);
  assert.equal(prospectSnapshot.plans.filter(p=>p.name==="Pesquisa de homologação").length,1);
  assert.equal(prospectSnapshot.plans.find(p=>p.name==="Pesquisa de homologação").draft,"Rascunho fictício sem envio.");
  await page.getByRole("tab",{name:"Empresas",exact:true}).click();
  assert.ok(await saveWorkbench.getByRole("button",{name:"Salvar alterações",exact:true}).isVisible());
  await researchTab.click();
  console.log("AUDIT_PROSPECT_PERSISTENT_SAVE_PASS");
  await researchPanel.getByText("Cadências de prospecção",{exact:true}).first().click();
  await researchPanel.getByRole("button",{name:/Cadência fictícia/}).click();
  const cadence=researchPanel.getByRole("region",{name:"Construtor de cadência"});
  await cadence.waitFor({state:"visible"});
  await page.setViewportSize({width:390,height:844});
  for(const name of ["Subir passo 1","Descer passo 1","Editar passo 1"]){
    const control=cadence.getByRole("button",{name,exact:true});
    const box=await control.boundingBox();
    assert.ok(box&&box.height>=44&&box.width>=44&&box.x>=0&&box.x+box.width<=390,"Ação da cadência fora da tela: "+name);
  }
  await page.setViewportSize({width:1366,height:900});
  console.log("AUDIT_CADENCE_TOUCH_CONTROLS_PASS");


  await page.getByRole("button",{name:"Campanhas",exact:true}).click();
  await page.getByRole("button",{name:"Transmissões",exact:true}).waitFor();
  assert.equal(await page.getByRole("button",{name:"Transmissões",exact:true}).getAttribute("aria-pressed"),"true");
  console.log("AUDIT_CAMPAIGN_NAV_PASS");
  await page.getByRole("button",{name:"Automações",exact:true}).click();
  await page.getByRole("button",{name:"Fluxos de conversa",exact:true}).click();
  const saveFlows=page.getByRole("button",{name:"Salvar automações",exact:true});
  await saveFlows.waitFor({state:"visible"});
  assert.equal(await saveFlows.count(),1);
  assert.ok(await saveFlows.isEnabled());
  const active=page.getByRole("checkbox",{name:"Ativo",exact:true});
  await active.waitFor({state:"visible"});
  const aligned=await active.evaluate(input=>{
   const label=input.closest("label"),text=label.querySelector("b"),a=input.getBoundingClientRect(),b=text.getBoundingClientRect();
   return b.left>=a.right+6&&Math.abs(a.top+a.height/2-b.top-b.height/2)<4;
  });
  assert.ok(aligned,"Estado do fluxo precisa ter rótulo e checkbox alinhados");
  const statusHeading=page.getByRole("heading",{name:"Estado do assistente",exact:true});
  assert.ok(await statusHeading.evaluate(el=>getComputedStyle(el).display.includes("flex")));
  assert.ok(await saveFlows.evaluate(el=>el.closest("header")!==null),"Salvar precisa estar no cabeçalho");
  await saveFlows.click({trial:true});
  assert.doesNotMatch(await page.locator("body").innerText(),/\bDot\b/);
  console.log("AUDIT_AUTOMATION_CONTROLS_PASS");
  console.log("AUDIT_AUTOMATION_COPY_PTBR_PASS");
  await page.getByRole("button",{name:"Rascunhos de mensagens",exact:true}).click();
  const draftFlows=page.getByRole("region",{name:/Fluxos de mensagens/});
  await draftFlows.getByRole("button",{name:"Abrir os seis fluxos",exact:true}).click();
  await draftFlows.getByText("Não consegui carregar os rascunhos. Tente novamente.",{exact:true}).waitFor();
  await draftFlows.getByRole("button",{name:"Abrir os seis fluxos",exact:true}).click();
  await draftFlows.getByLabel("Texto do rascunho",{exact:true}).waitFor();
  console.log("AUDIT_MESSAGE_FLOW_READ_RECOVERY_PASS");

  await page.getByRole("button",{name:"Assistente da empresa",exact:true}).click();
  const readiness=page.getByRole("region",{name:"ProAR IA por número"});
  const secondary=readiness.locator("article").filter({hasText:"Geral secundário fictício"});
  await secondary.waitFor();
  assert.match(await secondary.innerText(),/piloto deste canal ainda não está liberado/i);
  await page.getByRole("region",{name:"Serviços permitidos à IA"}).getByText(/1 serviço\(s\) disponíveis no catálogo com preço elegível; 0 selecionado\(s\) para a IA/).waitFor();
  console.log("AUDIT_IA_READINESS_PASS");
  await page.locator("#proar-header-assistant-dock").getByRole("button",{name:"Abrir ProAR IA",exact:true}).waitFor({state:"visible"});
  await page.locator("#proar-header-guide-dock").getByRole("button",{name:"Como fazer?",exact:true}).waitFor({state:"visible"});
  await page.getByRole("button",{name:"Geral secundário fictício",exact:false}).first().click();
  const extraLanding=page.locator("[data-channel-inbox-summary=true]:visible");
  await extraLanding.waitFor();
  assert.equal(await extraLanding.locator("article").count(),4);
  const landingCols=await extraLanding.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length);
  assert.ok([2,4].includes(landingCols),"Quarto KPI ficou órfão no canal adicional");
  console.log("AUDIT_ADDITIONAL_KPI_PARITY_PASS");

  await page.getByRole("button",{name:/CLIENTE FICTÍCIO/}).first().click();
  const composer=page.getByRole("textbox",{name:"Mensagem pelo WhatsApp 2",exact:true});
  await composer.waitFor({state:"visible"});
  await composer.fill("Rascunho fictício, não enviar");
  const send=page.getByRole("button",{name:"Enviar",exact:true});
  await send.waitFor({state:"visible"});
  const extraQueue=page.getByRole("complementary",{name:"Caixa de entrada do WhatsApp 2",exact:true});
  const beforeExtra=await extraQueue.boundingBox();assert.ok(beforeExtra.width>=319);
  const extraStrip=extraQueue.locator("[data-channel-inbox-filters]");
  await assertAllQuickFilters(extraStrip);
  const extraSort=extraQueue.getByRole("combobox",{name:"Ordenar conversas deste número"});
  const sectorSort=extraQueue.getByRole("combobox",{name:"Filtrar setor deste número"});
  for(const select of [extraSort,sectorSort]){
    const r=await select.boundingBox();
    assert.ok(r.x>=beforeExtra.x&&r.x+r.width<=beforeExtra.x+beforeExtra.width+1,"Seletor cortado na caixa adicional");
  }
  await extraSort.selectOption("recent");
  assert.equal(await extraSort.inputValue(),"recent");
  await extraSort.selectOption("priority");
  assert.equal(await extraSort.inputValue(),"priority");
  console.log("AUDIT_ADDITIONAL_FILTERS_FULLY_VISIBLE_PASS");
  assert.ok(await extraQueue.locator("[data-channel-inbox-search]").evaluate(el=>{const svg=el.querySelector("svg"),input=el.querySelector("input"),a=svg.getBoundingClientRect(),b=input.getBoundingClientRect();return getComputedStyle(svg).position==="absolute"&&a.left>=b.left&&a.right<=b.right&&parseFloat(getComputedStyle(input).paddingLeft)>=36}));
  assert.match(await extraQueue.getByRole("button",{name:"Abrir por número",exact:true}).innerText(),/^\s*Nova\s*$/);
  await page.getByRole("button",{name:"Ficha do cliente",exact:true}).click();
  const drawer=page.getByRole("complementary",{name:"Contexto da conversa",exact:true});
  await drawer.waitFor({state:"visible"});
  await drawer.getByText("CLIENTE FICTÍCIO",{exact:true}).waitFor({state:"visible"});
  assert.equal(await drawer.getByText("CLI-UUID-FICTICIO",{exact:true}).count(),0);
  const afterExtra=await extraQueue.boundingBox();assert.ok(Math.abs(afterExtra.width-beforeExtra.width)<=1,"A ficha não pode comprimir a fila adicional");
  await assertAllQuickFilters(extraStrip);
  for(const select of [extraSort,sectorSort]){const b=await select.boundingBox();assert.ok(b.x>=afterExtra.x&&b.x+b.width<=afterExtra.x+afterExtra.width+1,"Select adicional cortado com ficha aberta");}

  assert.equal(await drawer.evaluate(el=>getComputedStyle(el).position),"absolute");
  const box=await send.boundingBox(),side=await drawer.boundingBox();
  assert.ok(box.y+box.height<=900&&box.x+box.width<=side.x+1,"Enviar precisa permanecer visível e livre da ficha");
  await drawer.getByRole("button",{name:"Fechar contexto da conversa",exact:true}).click();
  await page.getByRole("button",{name:"Mais ações",exact:true}).click();
  assert.ok(await drawer.isVisible());
  assert.equal(await composer.inputValue(),"Rascunho fictício, não enviar");
  const actionBox=await send.boundingBox(), actionDrawer=await drawer.boundingBox();
  assert.ok(actionBox.x+actionBox.width<=actionDrawer.x+1,"Mais ações não pode cobrir Enviar");
  await drawer.getByRole("button",{name:"Fechar contexto da conversa",exact:true}).click();
  await composer.fill("");
  console.log("AUDIT_ATTENDANCE_DRAWER_PASS");
  const quick=page.getByRole("group",{name:"Filtros rápidos deste número"});
  await quick.getByRole("button",{name:/^Minhas/}).click();
  assert.equal(await quick.getByRole("button",{name:/^Minhas/}).getAttribute("aria-pressed"),"true");
  await page.getByText("Nenhuma conversa no filtro atual.",{exact:true}).waitFor();
  await quick.getByRole("button",{name:/^Todas/}).click();
  const sort=page.getByRole("combobox",{name:"Ordenar conversas deste número",exact:true});
  await sort.selectOption("recent");assert.equal(await sort.inputValue(),"recent");
  const extraSearch=extraQueue.getByRole("textbox",{name:"Buscar conversa neste número"});
  await extraSearch.fill("cliente ficticio");await extraQueue.getByRole("button",{name:/CLIENTE FICTÍCIO/}).first().waitFor();
  await extraSearch.fill("(11) 99999-0001");await extraQueue.getByRole("button",{name:/CLIENTE FICTÍCIO/}).first().waitFor();
  await extraSearch.fill("outro inexistente");await extraQueue.getByText("Nenhuma conversa no filtro atual.",{exact:true}).waitFor();
  await extraSearch.fill("");
  await page.getByRole("button",{name:"Abrir por número",exact:true}).click();
  await page.getByPlaceholder("(17) 99999-9999",{exact:true}).fill("(11) 99999-0001");
  await page.getByRole("button",{name:"Localizar conversa",exact:true}).click();
  await composer.waitFor({state:"visible"});
  const log=page.getByRole("log");
  const oldDay=new Date(Date.now()-86400000).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"});
  const todayDay=new Date().toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"});
  await log.getByText(oldDay,{exact:true}).waitFor();
  await log.getByText(todayDay,{exact:true}).waitFor();
  assert.equal(await log.getByText(/• Recebida/).count(),2);
  assert.ok(await log.locator("time[datetime]").first().getAttribute("title"));
  const department=page.getByRole("combobox",{name:"Filtrar setor deste número",exact:true});
  await department.selectOption("Financeiro");
  await page.getByText("Nenhuma conversa no filtro atual.",{exact:true}).waitFor();
  await department.selectOption("Geral");
  await page.getByRole("button",{name:/CLIENTE FICTÍCIO/}).first().waitFor();
  assert.equal(await department.getByRole("option",{name:"Comercial",exact:true}).count(),0);
  console.log("AUDIT_ATTENDANCE_SECTOR_PASS");
  console.log("AUDIT_ATTENDANCE_PARITY_PASS");
  await extraQueue.getByRole("button",{name:"Carregar mais",exact:true}).click();
  const older=extraQueue.getByRole("button",{name:/CONTATO ANTIGO FICTÍCIO/});
  await older.waitFor({state:"visible"});
  const extraRegion=page.getByRole("region",{name:"WhatsApp 2",exact:true});
  await extraRegion.getByText("Conta e conexão",{exact:true}).click();
  const refreshExtra=extraRegion.getByRole("button",{name:"Atualizar",exact:true});
  await composer.fill("Rascunho para recuperação fictícia");assert.ok(await send.isEnabled());
  extraAccountChanged=true;await refreshExtra.click();
  await extraRegion.getByText(/Este histórico pertence a outro número ou conexão/).waitFor();
  assert.ok(await composer.isDisabled());assert.ok(await send.isDisabled());assert.equal(await composer.inputValue(),"");
  extraAccountChanged=false;await refreshExtra.click();
  await extraRegion.getByText(/Este histórico pertence a outro número ou conexão/).waitFor({state:"hidden"});
  assert.equal(await composer.inputValue(),"Rascunho para recuperação fictícia");assert.ok(await send.isEnabled());
  console.log("AUDIT_ADDITIONAL_ACCOUNT_ORIGIN_PASS");
  extraConnectionFails=true;await refreshExtra.click();
  await extraRegion.getByText("Não foi possível confirmar a conexão. Envio desabilitado.",{exact:true}).waitFor();
  assert.ok(await older.isVisible());assert.ok(await send.isDisabled());
  extraConnectionFails=false;extraQueueFails=true;await refreshExtra.click();
  const queueAlert=extraQueue.getByRole("alert").filter({hasText:"Não foi possível consultar esta fila."});
  await queueAlert.waitFor();
  assert.equal(await older.count(),0);
  extraQueueFails=false;await queueAlert.getByRole("button",{name:"Tentar novamente",exact:true}).click();
  await older.waitFor({state:"visible"});
  await composer.waitFor({state:"visible"});assert.equal(await composer.inputValue(),"Rascunho para recuperação fictícia");
  extraThreadFails=true;await older.click();
  const threadAlert=extraRegion.getByRole("alert").filter({hasText:"Conversa indisponível"});
  await threadAlert.waitFor();
  extraThreadFails=false;await threadAlert.getByRole("button",{name:"Tentar novamente",exact:true}).click();
  await composer.waitFor({state:"visible"});
  console.log("AUDIT_ADDITIONAL_INBOX_RECOVERY_PASS");
  await page.getByRole("button",{name:"Grupos",exact:true}).click();
  const groupPanel=page.getByRole("region",{name:"Grupos de WhatsApp",exact:true});
  await groupPanel.getByText("A consulta dos grupos demorou mais que o esperado.",{exact:true}).waitFor({timeout:17000});
  await groupPanel.getByRole("button",{name:"Tentar novamente",exact:true}).click();
  await groupPanel.getByRole("button",{name:"GRUPO FICTÍCIO",exact:true}).waitFor();
  console.log("AUDIT_GROUP_RETRY_PASS");
  await page.getByRole("button",{name:"E-mail",exact:true}).click();
  const mail=page.getByRole("region",{name:"Webmail Locaweb",exact:true});
  await mail.getByRole("heading",{name:"Conectar conta da hospedagem",exact:true}).waitFor();
  assert.equal(await mail.getByRole("button",{name:"Adicionar conta",exact:true}).count(),0);
  const pwd=mail.getByPlaceholder("Digite a senha da conta",{exact:true});
  assert.equal(await pwd.getAttribute("type"),"password");
  await mail.getByRole("button",{name:"Mostrar senha",exact:true}).click();
  assert.equal(await pwd.getAttribute("type"),"text");
  await mail.getByRole("button",{name:"Ocultar senha",exact:true}).click();
  assert.equal(await pwd.getAttribute("type"),"password");
  console.log("AUDIT_WEBMAIL_FORM_PASS");
  mailConnected=true;await mail.getByRole("button",{name:"Atualizar",exact:true}).click();
  const newMail=mail.getByRole("button",{name:"Novo e-mail",exact:true});await newMail.waitFor();await newMail.click();
  const editor=mail.getByRole("form",{name:"Novo e-mail",exact:true});
  await editor.getByRole("textbox",{name:"Para",exact:true}).fill("destino@example.invalid");
  await editor.getByRole("textbox",{name:"Assunto",exact:true}).fill("Rascunho fictício");
  await editor.getByRole("textbox",{name:"Mensagem",exact:true}).fill("Texto fictício que não deve ser enviado.");
  await page.getByRole("button",{name:"Ações no sistema",exact:true}).click();
  await page.getByRole("button",{name:"E-mail",exact:true}).click();
  await editor.waitFor();assert.equal(await editor.getByRole("textbox",{name:"Mensagem",exact:true}).inputValue(),"Texto fictício que não deve ser enviado.");
  mailConnected=false;await mail.getByRole("button",{name:"Atualizar",exact:true}).click();
  await editor.getByText(/A conta original está indisponível/).waitFor();
  assert.equal(await editor.getByRole("textbox",{name:"Assunto",exact:true}).inputValue(),"Rascunho fictício");
  assert.equal(await editor.getByRole("textbox",{name:"Para",exact:true}).inputValue(),"destino@example.invalid");
  assert.ok(await editor.getByRole("button",{name:"Enviar e-mail",exact:true}).isDisabled());
  mailConnected=true;await mail.getByRole("button",{name:"Atualizar",exact:true}).click();
  await editor.getByText(/A conta original está indisponível/).waitFor({state:"hidden"});
  assert.equal(await editor.getByRole("textbox",{name:"Mensagem",exact:true}).inputValue(),"Texto fictício que não deve ser enviado.");
  page.once("dialog",dialog=>dialog.accept());await editor.getByRole("button",{name:"Fechar",exact:true}).click();
  console.log("AUDIT_WEBMAIL_DRAFT_RECOVERY_PASS");
  await page.getByRole("button",{name:"Funil (CRM)",exact:true}).click();
  const timeoutMessage=page.getByText("A consulta do funil demorou mais que o esperado. Tente novamente.",{exact:true});
  await timeoutMessage.waitFor({timeout:11000});
  const crmRetry=page.getByRole("alert").filter({hasText:"A consulta do funil demorou"}).getByRole("button",{name:"Tentar novamente",exact:true});
  const retryStarted=Date.now();await crmRetry.click();
  await page.getByText(/Nenhum registro do funil nesta página/).waitFor({timeout:4000});
  assert.ok(Date.now()-retryStarted<4000,"A resposta imediata da API fictícia deve encerrar a espera");
  console.log("AUDIT_CRM_TIMEOUT_RETRY_PASS");
  const metrics=page.locator('[aria-label="Indicadores filtrados do canal CRM"]');
  await metrics.waitFor();
  assert.match(await metrics.innerText(),/REGISTROS DO FUNIL\s+43/);
  await page.getByText(/WhatsApp final 5678/).waitFor();
  await page.getByRole("combobox",{name:"Origem",exact:true}).selectOption("Site");
  await page.getByText(/Consulta parcial: indicadores dos registros encontrados/).waitFor();
  assert.match(await metrics.innerText(),/REGISTROS DO FUNIL\s+3/);
  console.log("AUDIT_CRM_PIPELINE_SCOPE_PASS");
  crmMode="record";
  const refreshCrm=page.getByRole("button",{name:"Atualizar funil",exact:true});
  await refreshCrm.click();
  const crmCard=page.getByRole("article").filter({hasText:"CLIENTE CRM FICTÍCIO"});
  const draftCrm=crmCard.getByRole("button",{name:"Criar rascunho",exact:true});
  await draftCrm.waitFor();assert.equal(await draftCrm.isEnabled(),true);
  await draftCrm.click();await page.getByRole("region",{name:"Conferir ação do CRM"}).waitFor();
  crmMode="unavailable";await refreshCrm.click();
  await page.getByText(/Exibindo a última consulta confirmada/).waitFor();
  assert.equal(await draftCrm.isDisabled(),true);
  assert.equal(await crmCard.getByRole("combobox",{name:"Origem"}).isDisabled(),true);
  assert.equal(await page.getByRole("region",{name:"Conferir ação do CRM"}).count(),0);
  crmMode="invalid";await refreshCrm.click();
  await page.getByText("A resposta do funil está incompleta. Tente novamente.",{exact:true}).waitFor();
  assert.equal(await draftCrm.isDisabled(),true);
  crmMode="record";await refreshCrm.click();
  await page.getByText(/Exibindo a última consulta confirmada/).waitFor({state:"hidden"});
  assert.equal(await draftCrm.isEnabled(),true);
  crmMode="denied";await refreshCrm.click();
  await page.getByText(/Seu acesso ao funil não pôde ser confirmado/).waitFor();
  assert.equal(await crmCard.count(),0);
  crmMode="record";await refreshCrm.click();await crmCard.waitFor();
  assert.equal(await draftCrm.isEnabled(),true);
  console.log("AUDIT_CRM_STALE_ACCESS_RECOVERY_PASS");
  const searchCrm=page.getByRole("textbox",{name:"Buscar nesta página"});
  for(const term of ["cliente crm ficticio","(11) 99999-0088"]){
   await searchCrm.fill(term);await crmCard.waitFor();
   await page.getByText(/1 de 1 oportunidades nesta página/).waitFor();
   await metrics.waitFor();assert.match(await metrics.innerText(),/REGISTROS DO FUNIL\s+1/);
  }
  await searchCrm.fill("outro cliente");
  await page.getByText(/Nenhuma oportunidade corresponde aos filtros/).waitFor();
  await metrics.waitFor();assert.match(await metrics.innerText(),/REGISTROS DO FUNIL\s+0/);
  await page.getByRole("button",{name:"Limpar filtros",exact:true}).click();
  await crmCard.waitFor();assert.equal(await searchCrm.inputValue(),"");
  console.log("AUDIT_CRM_SEARCH_PARITY_PASS");
  crmMode="layout";await refreshCrm.click();
  const board=page.locator('[data-crm-layout]');
  const layoutClient=board.getByText("CLIENTE DE EXEMPLO COM NOME COMPRIDO",{exact:true});await layoutClient.waitFor();
  const stageQual=board.getByRole("region",{name:"Qualificação",exact:true});
  const stageSent=board.getByRole("region",{name:"Orçamento enviado",exact:true});
  const stageDone=board.getByRole("region",{name:"OS concluída",exact:true});
  assert.equal(await stageQual.getAttribute("data-crm-tone"),"blue");
  assert.equal(await stageSent.getAttribute("data-crm-tone"),"amber");
  assert.equal(await stageDone.getAttribute("data-crm-tone"),"green");
  await readable(stageQual.getByRole("heading",{name:/Qualificação/}));
  await readable(stageSent.getByText(/Retorno elegível/));
  const views=page.getByRole("group",{name:"Visualização do funil"});
  await views.getByRole("button",{name:"Lista",exact:true}).click();
  assert.equal(await board.getAttribute("data-crm-layout"),"list");
  assert.equal(await views.getByRole("button",{name:"Lista",exact:true}).getAttribute("aria-pressed"),"true");
  const desktopColumns=await board.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length);assert.equal(desktopColumns,1);
  await views.getByRole("button",{name:"Quadro",exact:true}).click();
  assert.equal(await board.getAttribute("data-crm-layout"),"board");
  await page.setViewportSize({width:390,height:844});
  const boxesCrm=await board.locator(":scope > section").evaluateAll(els=>els.map(el=>({x:el.getBoundingClientRect().left,y:el.getBoundingClientRect().top,right:el.getBoundingClientRect().right})));
  assert.ok(boxesCrm.every(b=>Math.abs(b.x-boxesCrm[0].x)<2&&b.right<=390),"Etapas devem empilhar sem sair da tela no celular");
  assert.ok(boxesCrm[1].y>boxesCrm[0].y&&boxesCrm[2].y>boxesCrm[1].y);
  assert.ok(await board.getByRole("button",{name:"Abrir conversa",exact:true}).first().evaluate(el=>el.getBoundingClientRect().height>=44));
  await page.setViewportSize({width:1366,height:900});
  console.log("AUDIT_CRM_STAGE_LAYOUT_PASS");
  const sentCards=stageSent.getByRole("article");
  assert.match(await sentCards.first().innerText(),/SEGUNDO CLIENTE EXEMPLO/);
  const sortCrm=page.getByRole("combobox",{name:"Ordenar oportunidades",exact:true});
  await sortCrm.selectOption("value");assert.match(await sentCards.first().innerText(),/CLIENTE SEM RETORNO HABILITADO/);
  assert.equal(await sentCards.first().getByText(/Retorno elegível/).count(),0);
  await sortCrm.selectOption("returns");assert.match(await sentCards.first().innerText(),/SEGUNDO CLIENTE EXEMPLO/);
  const returnsCrm=page.getByRole("button",{name:"Retornos elegíveis (1)",exact:true});
  await returnsCrm.click();assert.equal(await returnsCrm.getAttribute("aria-pressed"),"true");
  await page.getByText(/1 de 4 oportunidades nesta página/).waitFor();
  assert.equal(await board.getByRole("article").count(),1);
  await metrics.waitFor();assert.match(await metrics.innerText(),/REGISTROS DO FUNIL\s+1/);
  await page.getByRole("button",{name:"Limpar filtros",exact:true}).click();
  await page.getByText(/4 de 4 oportunidades nesta página/).waitFor();
  assert.equal(await returnsCrm.getAttribute("aria-pressed"),"false");
  console.log("AUDIT_CRM_RETURN_PRIORITY_PASS");
  principalFixture=true;await page.goto(base+"/atendimento");
  await page.getByRole("complementary",{name:"Caixa de entrada"}).getByRole("button",{name:/CLIENTE PRINCIPAL FICTÍCIO/}).first().click();
  const message=page.getByRole("textbox",{name:"Mensagem ao cliente",exact:true});
  await message.waitFor();
  const utility=page.getByRole("group",{name:"Ferramentas da mensagem",exact:true});
  await utility.waitFor();
  const summaries=utility.locator("details:not(details details)>summary");
  assert.equal(await summaries.count(),4);
  const boxes=await summaries.evaluateAll(els=>els.map(el=>({y:el.getBoundingClientRect().top,h:el.getBoundingClientRect().height})));
  assert.ok(boxes.every(b=>Math.abs(b.y-boxes[0].y)<4),"Quatro ferramentas fechadas devem caber em uma linha no desktop");
  await utility.getByText("ProAR IA",{exact:true}).click();
  await utility.getByRole("button",{name:"Sugerir mensagem",exact:false}).waitFor();
  assert.ok(await message.isVisible());
  await utility.getByText("ProAR IA",{exact:true}).click();
  await utility.getByText("Respostas rápidas",{exact:true}).click();
  await utility.getByRole("searchbox",{name:"Buscar respostas rápidas",exact:true}).waitFor();
  assert.ok(await message.isVisible());
  await utility.getByText("Respostas rápidas",{exact:true}).first().click();
  await page.getByRole("button",{name:"Nota interna",exact:true}).click();
  assert.equal(await utility.count(),0);
  await page.getByRole("button",{name:"Mensagem ao cliente",exact:true}).click();
  assert.ok(await utility.isVisible());
  {
    const send=page.getByRole("button",{name:"Enviar resposta",exact:true});
    assert.ok(await send.isDisabled(),"Nenhuma mensagem fictícia deve ser enviada");
  }
  console.log("AUDIT_PRIMARY_COMPOSER_PASS");
  const primaryInbox=page.getByRole("complementary",{name:"Caixa de entrada",exact:true});
  await primaryInbox.locator("summary").filter({hasText:"Mais filtros"}).first().click();
  await primaryInbox.getByText("Filtrar mensagens da fila",{exact:true}).click();
  const queueStart=primaryInbox.getByLabel("Fila: De",{exact:true}),queueEnd=primaryInbox.getByLabel("Fila: Até",{exact:true});
  await queueStart.fill(date.split("-").reverse().join("/"));
  assert.equal(await queueStart.inputValue(),date.split("-").reverse().join("/"));
  await queueEnd.fill("31/02/2026");
  await primaryInbox.getByRole("alert").filter({hasText:"Informe datas válidas"}).waitFor();
  await primaryInbox.getByRole("button",{name:"Limpar filtros de mensagens",exact:true}).click();
  assert.equal(await queueStart.inputValue(),"");assert.equal(await queueEnd.inputValue(),"");
  await primaryInbox.getByRole("button",{name:/CLIENTE PRINCIPAL FICTÍCIO/}).first().waitFor();
  await primaryInbox.locator("summary").filter({hasText:"Mais filtros"}).first().click();
  const threadMenu=page.locator("details[data-proar-thread-tools=principal]>summary");
  await threadMenu.click();
  const threadFilters=page.getByRole("search",{name:"Busca nesta conversa"});
  await threadFilters.getByText("Filtrar por data ou anexo",{exact:true}).click();
  const threadStart=threadFilters.getByLabel("Conversa: De",{exact:true}),threadEnd=threadFilters.getByLabel("Conversa: Até",{exact:true});
  await threadStart.fill("28/12/2026");await threadEnd.fill("27/12/2026");
  await threadFilters.getByRole("alert").filter({hasText:"A data inicial deve vir"}).waitFor();
  await threadFilters.getByRole("button",{name:"Limpar filtros",exact:true}).click();
  assert.equal(await threadStart.inputValue(),"");assert.equal(await threadEnd.inputValue(),"");
  await threadFilters.getByText("Filtrar por data ou anexo",{exact:true}).click();
  await threadMenu.click();
  console.log("AUDIT_ATTENDANCE_DATE_FILTERS_PASS");

  for(const width of [1280,1366]){
    await page.setViewportSize({width,height:900});
    const primaryQueue=page.getByRole("complementary",{name:"Caixa de entrada",exact:true});
    const before=await primaryQueue.boundingBox();assert.ok(before.width>=319);
    const strip=primaryQueue.locator("[data-channel-inbox-filters]");
    await assertAllQuickFilters(strip);
    const sector=primaryQueue.getByRole("combobox",{name:"Filtrar setor",exact:true});
    const ordering=primaryQueue.getByRole("combobox",{name:"Ordenar conversas",exact:true});
    for(const select of [sector,ordering]){
     const box=await select.boundingBox();assert.ok(box.x>=before.x&&box.x+box.width<=before.x+before.width+1,"Ordenação ou setor cortado");
    }
    await ordering.selectOption("recent");assert.equal(await ordering.inputValue(),"recent");
    await ordering.selectOption("priority");

    await page.locator("button[aria-controls=proar-chat-context]").click();
    const contextDrawer=page.getByRole("complementary",{name:"Contexto do atendimento",exact:true});
    const after=await primaryQueue.boundingBox();assert.ok(Math.abs(before.width-after.width)<=1,"A ficha não pode comprimir a fila principal");
    await assertAllQuickFilters(strip);
    for(const select of [sector,ordering]){const b=await select.boundingBox();assert.ok(b.x>=after.x&&b.x+b.width<=after.x+after.width+1,"Select cortado com ficha aberta");}

    assert.equal(await contextDrawer.evaluate(el=>getComputedStyle(el).position),"absolute");
    assert.ok((await page.getByRole("region",{name:"Conversa",exact:true}).boundingBox()).width>=300,"A conversa deve continuar legível");
    await page.locator("button[aria-controls=proar-chat-context]").click();
  }
  console.log("AUDIT_INBOX_QUEUE_STABLE_PASS");
  console.log("AUDIT_PRIMARY_QUEUE_SETTINGS_PASS");
  const adminMenu=page.locator('summary[aria-label="Administração"]');
  await adminMenu.click();
  const nav=page.getByRole("navigation",{name:"Ferramentas administrativas",exact:true});
  await nav.waitFor();
  const adminBounds=await nav.boundingBox();
  assert.ok(adminBounds.width>=230&&adminBounds.x+adminBounds.width<=1366&&adminBounds.y>=0&&adminBounds.y+adminBounds.height<=900);
  const connectionButton=nav.getByRole("button",{name:"Conexão WhatsApp",exact:true});
  const accountsButton=nav.getByRole("button",{name:"Contas de WhatsApp",exact:true});
  assert.notEqual(await connectionButton.locator("svg").getAttribute("class"),await accountsButton.locator("svg").getAttribute("class"));
  await connectionButton.click();
  const primaryButtons=page.locator("[data-whatsapp-connection] [data-whatsapp-primary]");
  assert.equal(await primaryButtons.count(),3);
  for(const button of await primaryButtons.all()){await button.waitFor();await readable(button,7);}
  console.log("AUDIT_WHATSAPP_CONNECTION_CONTRAST_PASS");
  const consultConnection=page.getByRole("button",{name:"Consultar conexão",exact:true});
  await consultConnection.waitFor();
  if(!await consultConnection.isDisabled())await consultConnection.click();
  await expect(consultConnection).toBeDisabled();
  await readable(consultConnection,4.5);
  await expect(consultConnection).toBeEnabled();
  console.log("AUDIT_DISABLED_CONNECTION_CONTRAST_PASS");

  await adminMenu.click();
  await nav.getByRole("button",{name:"Lembretes",exact:true}).click();
  await page.getByRole("heading",{name:"Histórico de mensagens e lembretes",exact:true}).waitFor();
  const reminderDate=page.getByRole("textbox",{name:"Data",exact:true});
  const warningsButton=page.getByRole("button",{name:"Ver problemas de envio",exact:true});
  const unassignedButton=page.getByRole("button",{name:"Ver sem responsável",exact:true});
  await readable(warningsButton,4.5);await readable(unassignedButton,4.5);
  const warningRect=await warningsButton.boundingBox(),unassignedRect=await unassignedButton.boundingBox();
  assert.ok(unassignedRect.x>=warningRect.x+warningRect.width+6||unassignedRect.y>=warningRect.y+warningRect.height+6,"Botões de lembretes sem respiro");
  await reminderDate.fill("29122026");
  assert.equal(await reminderDate.inputValue(),"29/12/2026");
  await page.getByText("FIXTURE NOTURNO",{exact:true}).waitFor();
  assert.equal(await page.getByText("FIXTURE DIURNO",{exact:true}).count(),0);
  await reminderDate.fill("30122026");
  await page.getByText("FIXTURE DIURNO",{exact:true}).waitFor();
  assert.equal(await page.getByText("FIXTURE NOTURNO",{exact:true}).count(),0);
  const clearReminder=page.getByRole("button",{name:"Limpar filtros",exact:true});
  await clearReminder.click();
  await expect(reminderDate).toHaveValue("");
  await page.getByText("FIXTURE NOTURNO",{exact:true}).waitFor();
  await page.getByText("FIXTURE DIURNO",{exact:true}).waitFor();
  // Clearing an incomplete date must reset the visible draft even when its canonical value is already empty.
  await reminderDate.fill("31/02/2026");
  await expect(reminderDate).toHaveAttribute("aria-invalid","true");
  await clearReminder.click();
  await expect(reminderDate).toHaveValue("");
  await expect(reminderDate).not.toHaveAttribute("aria-invalid","true");
  await page.getByText("FIXTURE NOTURNO",{exact:true}).waitFor();
  await page.getByText("FIXTURE DIURNO",{exact:true}).waitFor();
  console.log("AUDIT_REMINDERS_LOCAL_DAY_CONTRAST_PASS");

  await adminMenu.click();await accountsButton.click();
  const unified=page.getByRole("region",{name:"Fila unificada de WhatsApps",exact:true});
  const unifiedExtra=unified.getByRole("button",{name:/CLIENTE FICTÍCIO/});
  const unifiedPrincipal=unified.getByRole("button",{name:/CLIENTE PRINCIPAL FICTÍCIO/});
  await unifiedExtra.waitFor();await unifiedPrincipal.waitFor();
  const unifiedSearch=unified.getByRole("textbox",{name:"Buscar em todos os WhatsApps"});
  await unifiedSearch.fill("(11) 99999-0001");await unifiedExtra.waitFor();assert.equal(await unifiedPrincipal.count(),0);
  await unifiedSearch.fill("");await unifiedPrincipal.waitFor();
  const unifiedRefresh=unified.getByRole("button",{name:"Atualizar",exact:true});
  extraQueueFails=true;await unifiedRefresh.click();await unifiedExtra.waitFor({state:"detached"});assert.ok(await unifiedPrincipal.isVisible());
  await unified.getByText(/Os totais são parciais/).waitFor();
  extraQueueFails=false;await unifiedRefresh.click();await unifiedExtra.waitFor();
  console.log("AUDIT_UNIFIED_INBOX_PARITY_PASS");
  await page.setViewportSize({width:390,height:844});
  await page.goto(base+"/atendimento");
  await adminMenu.waitFor();
  await adminMenu.click();
  await nav.waitFor();
  const mobileAdminBounds=await nav.boundingBox();
  assert.ok(mobileAdminBounds.x>=0&&mobileAdminBounds.y>=0&&mobileAdminBounds.x+mobileAdminBounds.width<=390&&mobileAdminBounds.y+mobileAdminBounds.height<=844);
  await adminMenu.press("Escape");
  await nav.waitFor({state:"hidden"});
  await page.setViewportSize({width:1366,height:900});
  console.log("AUDIT_ADMIN_MENU_PASS");


 await page.goto(base+"/atendimento/pendencias");
  await page.getByText("Geral fictício",{exact:true}).waitFor();
  assert.match(await page.getByRole("region",{name:"Fila do WhatsApp — todas as datas"}).innerText(),/9\s+aguardando resposta humana.*23\s+conversas consultadas/s);

  const pendingTools=page.getByRole("group",{name:"Ferramentas das pendências"});
  const pendingIA=pendingTools.getByRole("button",{name:"Abrir ProAR IA",exact:true});
  const pendingHelp=pendingTools.getByRole("button",{name:"Como fazer?",exact:true});
  await pendingIA.waitFor({state:"visible"});await pendingHelp.waitFor({state:"visible"});
  for(const width of [1366,390,320]){
    await page.setViewportSize({width,height:844});
    await page.evaluate(()=>window.scrollTo(0,0));
    const a=await pendingIA.boundingBox(),b=await pendingHelp.boundingBox(),header=await pendingTools.locator("..").boundingBox();
    assert.ok(a.x>=0&&b.x>=0&&a.x+a.width<=width&&b.x+b.width<=width&&a.y>=0&&b.y>=0&&a.y+a.height<250&&b.y+b.height<250&&a.y+a.height<=header.y+header.height+1&&b.y+b.height<=header.y+header.height+1,"Ferramentas fora do cabeçalho "+JSON.stringify({width,a,b,header}));
    assert.ok(a.x+a.width<=b.x||b.x+b.width<=a.x||a.y+a.height<=b.y||b.y+b.height<=a.y,"Assistente e ajuda não podem sobrepor");
  }
  await page.setViewportSize({width:1366,height:900});
  console.log("AUDIT_PENDING_HEADER_DOCK_PASS");
  console.log("AUDIT_PENDING_SCOPE_PASS");
 }catch(error){await page.screenshot({path:"/tmp/proar-layout-fixtures/audit-mobile-attendance-failure.png"});console.error("AUDIT_MOBILE_ATTENDANCE_FAILURE",(await page.locator("body").innerText()).slice(0,2300));throw error;}
 await context.close();
}finally{await browser.close();}
