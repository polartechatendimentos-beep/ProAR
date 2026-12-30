// Compiled UI, fictional company and no external requests or writes.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const base="http://127.0.0.1:3107",companyId="principal-fixture",now=new Date().toISOString();
const actor={username:"fixture",displayName:"Operador fictício",role:"Administrador",sectors:["Geral"],writeSectors:["Geral"],canWrite:true,admin:true};
const auth={authenticated:true,companyId,username:actor.username,displayName:actor.displayName,role:actor.role,permissions:["*"]};
const settings={companyId,revision:1,botEnabled:false,companyName:"EMPRESA FICTÍCIA",greeting:"",quickReplies:[],flows:[]};
const chat=(phone,name,revision=1)=>({companyId,phone,name,revision,sector:"Geral",stage:"Em atendimento",assignee:"",botPaused:true,optOut:false,requests:[],messages:[{id:"fixture-in-"+phone,direction:"in",text:"Contato fictício",at:now,status:"accepted",origin:{accountNumber:"5511912345678",channel:"principal",instance:"fixture"}}],updatedAt:now});
const first=chat("5511999990010","CLIENTE ATUAL FICTÍCIO"),older=chat("5511999990011","CLIENTE ANTERIOR FICTÍCIO"),revised={...older,name:"CLIENTE ANTERIOR ATUALIZADO",revision:2};
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:1366,height:900},locale:"pt-BR",serviceWorkers:"block"});
 await context.addInitScript(()=>localStorage.setItem("proar-chatdesk-theme","dark"));
 let mode="normal",secondReads=0;
 const blockedWrites=[];
 await context.route("**/*",async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==base)return route.abort();
  if(!url.pathname.startsWith("/api/"))return route.continue();
  if(req.method()!=="GET"){blockedWrites.push(url.pathname);return route.fulfill({status:403,json:{error:"Fixture: gravação desabilitada"}});}
  if(url.pathname==="/api/auth")return route.fulfill({json:auth});
  if(url.pathname==="/api/atendimento"){
   if(url.searchParams.has("phone"))return route.fulfill({json:{chat:url.searchParams.get("phone")===first.phone?first:mode==="revised"?revised:older}});
   const offset=Number(url.searchParams.get("offset")||0);
   if(offset===100){
    secondReads++;
    if(mode==="denied")return route.fulfill({status:401,contentType:"text/plain",body:"Sessão encerrada"});
    if(mode==="failure")return route.fulfill({status:503,json:{error:"Fixture: indisponível"}});
   }
   return route.fulfill({json:{companyId,actor,settings,history:[],items:offset===0?[first]:[mode==="revised"?revised:older],hasMore:offset===0,nextOffset:offset===0?100:101}});
  }
  if(url.pathname==="/api/atendimento/whatsapp-contas")return route.fulfill({json:{accounts:[{channel:"principal",accountNumber:"5511912345678",label:"Geral"}],defaultAccountNumber:"5511912345678"}});
  if(url.pathname==="/api/atendimento/webmail"&&url.searchParams.has("watch"))return route.fulfill({json:{accounts:[],markers:[],inbox:{items:[],connected:0,unavailable:0,state:"ready"}}});
  if(url.pathname==="/api/atendimento/webmail"&&url.searchParams.has("accounts"))return route.fulfill({json:{accounts:[]}});
  if(url.pathname==="/api/proar-internal-assistant")return route.fulfill({json:{companyId,username:actor.username}});
  return route.fulfill({status:503,json:{error:"Fixture: integração indisponível"}});
 });
 const page=await context.newPage();
 await page.goto(base+"/atendimento");const queue=page.getByRole("complementary",{name:"Caixa de entrada",exact:true});
 await queue.getByRole("button",{name:/^CLIENTE ATUAL FICTÍCIO/}).waitFor();
 await queue.getByRole("button",{name:"Carregar mais atendimentos",exact:true}).click();
 await queue.getByRole("button",{name:/^CLIENTE ANTERIOR FICTÍCIO/}).waitFor();
 const prior=secondReads;mode="revised";const refresh=page.getByTitle("Atualizar atendimentos");await refresh.click();
 await queue.getByRole("button",{name:/^CLIENTE ANTERIOR ATUALIZADO/}).waitFor();
 assert.ok(secondReads>prior);assert.equal(await queue.getByRole("button",{name:/^CLIENTE ANTERIOR FICTÍCIO/}).count(),0);
 mode="failure";await refresh.click();
 const alert=page.getByRole("alert").filter({hasText:"A lista anterior pode estar desatualizada."});
 await alert.waitFor();assert.ok(await queue.getByRole("button",{name:/^CLIENTE ANTERIOR ATUALIZADO/}).isVisible());
 mode="revised";await alert.getByRole("button",{name:"Tentar novamente",exact:true}).click();await alert.waitFor({state:"hidden"});
 await queue.getByRole("button",{name:/^CLIENTE ANTERIOR ATUALIZADO/}).click();
 const composer=page.getByRole("textbox",{name:"Mensagem ao cliente",exact:true});await composer.waitFor();await composer.fill("Rascunho fictício");
 mode="denied";await refresh.click();
 await page.getByRole("heading",{name:"Entre para acessar o atendimento",exact:true}).waitFor();
 assert.equal(await queue.count(),0);assert.equal(await composer.count(),0);
 assert.deepEqual(blockedWrites.filter(path=>path==="/api/atendimento"||path==="/api/atendimento/iniciar"||path.startsWith("/api/whatsapp")),[]);
 console.log("AUDIT_PRINCIPAL_INBOX_RECOVERY_PASS");
}finally{await browser.close();}
