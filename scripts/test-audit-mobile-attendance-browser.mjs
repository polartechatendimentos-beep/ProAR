// Browser regression with fictional customer data. No remote services or writes.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
import {mkdir} from "node:fs/promises";
const base="http://127.0.0.1:3107";
const companyId="audit-3-fixture",date=new Date().toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"});
const example={client:"Prefeitura fictícia",unit:"UBS FICTÍCIA",customerHistoryGroup:"1",service:"Manutenção fictícia",tech:"Técnico fictício",date,time:"13:00",address:"Rua Fictícia 50",status:"Agendada",equipmentIds:[],checkInAt:"",fieldVersion:0,diagnosis:"",executedService:"",mobileChecklist:{},evidence:{before:false,after:false,signature:false}};
const orders=[{...example,id:"#OS-TESTE-1"},{...example,id:"#OS-TESTE-2",unit:"GABINETE FICTÍCIO",time:"09:00"},{...example,id:"#OS-TESTE-3",customerHistoryGroup:"2",unit:"UNIDADE NÃO VINCULADA",time:"10:00"}];
const auth={authenticated:true,companyId,username:"fixture",displayName:"Operador fictício",role:"Administrador",permissions:["*"]};
const queue={companyId,actor:{username:"fixture",displayName:"Operador fictício",role:"Administrador",sectors:["Geral"],writeSectors:["Geral"],canWrite:true,admin:true},items:[],hasMore:false,nextOffset:0,history:[],settings:{companyId,revision:1,botEnabled:false,companyName:"EMPRESA FICTÍCIA",greeting:"",quickReplies:[],flows:[]}};
const mobile={connected:true,stateFound:true,mode:"operational",user:{displayName:"Operador fictício",role:"Administrador",scope:companyId+":fixture",manager:true,canEdit:false,canApprove:false,linkedEmployee:false},orders,summary:{today:3,inProgress:0,pending:3},lastReadAt:new Date().toISOString(),notice:"Fixture local",offlineAccessUntil:Date.now()+3600000};
const browser=await chromium.launch({headless:true});
await mkdir("/tmp/proar-layout-fixtures",{recursive:true});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},locale:"pt-BR",serviceWorkers:"block"});
 await context.addInitScript(()=>{localStorage.setItem("proar-mobile-theme","dark");localStorage.setItem("proar-chatdesk-theme","dark");localStorage.setItem("proar-system-theme","dark");});
 await context.route("**/*",async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==base)return route.abort();
  if(!url.pathname.startsWith("/api/"))return route.continue();
  if(req.method()!=="GET")return route.fulfill({status:403,json:{error:"Fixture: writes disabled"}});
  if(url.pathname==="/api/mobile/bootstrap")return route.fulfill({json:mobile});
  // An invalid successful response from an auxiliary service must not crash the whole Mobile.
  if(url.pathname==="/api/work-routes")return route.fulfill({json:{}});
  if(url.pathname==="/api/auth")return route.fulfill({json:auth});
  if(url.pathname==="/api/atendimento")return route.fulfill({json:queue});
  if(url.pathname==="/api/atendimento/pendencias")return route.fulfill({json:{today:date,tomorrow:date,generatedAt:new Date().toISOString(),complete:true,recentConfirmed:true,queue:{waiting:9,unassigned:7,total:23,complete:true},queueScope:{label:"Geral fictício",accountNumber:"5511912345678",channel:"2"},conversations:{total:0,items:[]},quotes:{total:0,items:[]},visits:{total:0,items:[]}}});
  if(url.pathname==="/api/atendimento/whatsapp-contas")return route.fulfill({json:{accounts:[{channel:"principal",accountNumber:"5511912345678",label:"Geral"},{channel:"2",accountNumber:"5511912345670",label:"Geral secundário fictício",pilotStatus:"server_disabled"}],defaultAccountNumber:"5511912345678"}});
  if(url.pathname==="/api/atendimento/ia-homologacao")return route.fulfill({json:{rows:[{id:"SRV-TESTE",name:"Serviço fictício",active:true,price:180,selectable:true,bookingReady:false,duration:null,blockReason:null}]}});
  // Unknown endpoints are unavailable, not a successful response with an invalid schema.
  return route.fulfill({status:503,json:{error:"Fixture: integration unavailable"}});
 });
 const page=await context.newPage();
 page.on("pageerror",error=>console.error("AUDIT_BROWSER_PAGE_ERROR",error.stack||error.message));
 async function readable(loc){
  const ratio=await loc.evaluate(el=>{
   const cvs=document.createElement("canvas");cvs.width=cvs.height=1;const ctx=cvs.getContext("2d");
   const rgba=c=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=c;ctx.fillRect(0,0,1,1);return Array.from(ctx.getImageData(0,0,1,1).data)};
   const fg=rgba(getComputedStyle(el).color);
   let n=el,bg;while(n){const c=rgba(getComputedStyle(n).backgroundColor);if(c[3]>240){bg=c;break;}n=n.parentElement;}
   const lum=c=>c.slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0);
   return bg?(Math.max(lum(fg),lum(bg))+.05)/(Math.min(lum(fg),lum(bg))+.05):0;
  });assert.ok(ratio>=4.5,"Contraste insuficiente: "+ratio);
 }
 try{
  await page.goto(base+"/mobile");
  await page.getByRole("navigation",{name:"Navegação ProAR Mobile"}).getByRole("button",{name:"Agenda",exact:true}).click();
  const card=page.getByRole("button",{name:/Consultar #OS-TESTE-1/});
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
  const setup=page.getByRole("complementary",{name:"Caixa de entrada"}).getByRole("button",{name:"Configurar WhatsApp"});await readable(setup);
  await page.getByRole("button",{name:"Ações no sistema",exact:true}).click();
  await page.getByRole("heading",{name:"Ações no sistema",level:1}).waitFor();
  await readable(page.getByText("AÇÕES REAIS NO PROAR",{exact:true}));await readable(page.getByText("CATÁLOGO REAL • TABELA PADRÃO",{exact:true}));
  console.log("AUDIT_ATTENDANCE_CONTRAST_PASS");
  await page.getByRole("button",{name:"Prospecção IA",exact:true}).click();
  await page.getByRole("button",{name:"Campanhas",exact:true}).click();
  await page.getByRole("button",{name:"Transmissões",exact:true}).waitFor();
  assert.equal(await page.getByRole("button",{name:"Transmissões",exact:true}).getAttribute("aria-pressed"),"true");
  console.log("AUDIT_CAMPAIGN_NAV_PASS");
  await page.getByRole("button",{name:"Automações",exact:true}).click();
  await page.getByRole("button",{name:"Assistente da empresa",exact:true}).click();
  const readiness=page.getByRole("region",{name:"ProAR IA por número"});
  const secondary=readiness.locator("article").filter({hasText:"Geral secundário fictício"});
  await secondary.waitFor();
  assert.match(await secondary.innerText(),/piloto deste canal ainda não está liberado/i);
  await page.getByRole("region",{name:"Serviços permitidos à IA"}).getByText(/1 serviço\(s\) disponíveis no catálogo com preço elegível; 0 selecionado\(s\) para a IA/).waitFor();
  console.log("AUDIT_IA_READINESS_PASS");
  await page.goto(base+"/atendimento/pendencias");
  await page.getByText("Geral fictício",{exact:true}).waitFor();
  assert.match(await page.getByRole("region",{name:"Fila do WhatsApp — todas as datas"}).innerText(),/9\s+aguardando resposta humana.*23\s+conversas consultadas/s);
  console.log("AUDIT_PENDING_SCOPE_PASS");
 }catch(error){await page.screenshot({path:"/tmp/proar-layout-fixtures/audit-mobile-attendance-failure.png"});console.error("AUDIT_MOBILE_ATTENDANCE_FAILURE",(await page.locator("body").innerText()).slice(0,2300));throw error;}
 await context.close();
}finally{await browser.close();}
