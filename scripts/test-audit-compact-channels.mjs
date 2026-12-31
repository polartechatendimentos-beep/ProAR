// Isolated, read-only channel layout fixtures. Route overrides never reach the provider.
import assert from "node:assert/strict";
export async function auditCompactChannels(page) {
 const groupUrl=/\/api\/atendimento\/grupos(?:\?|$)/;
 const mailUrl=/\/api\/atendimento\/webmail(?:\?|$)/;
 const account={id:"b".repeat(24),address:"teste@example.invalid",persistence:"saved"};
 const entries=Array.from({length:50},(_,i)=>({uid:i+1,from:"Contato fictício "+(i+1),subject:"Assunto compacto "+(i+1),date:"2026-12-30T15:35:00Z",unread:i%2===0}));
 const groups=Array.from({length:50},(_,i)=>({id:"grupo-fixture-"+i,name:"GRUPO COMPACTO "+(i+1)}));
 const wav=Buffer.alloc(8044,128);Buffer.from("52494646641f000057415645666d74201000000001000100401f0000401f00000100080064617461401f0000","hex").copy(wav);
 let groupFailure=false,groupReads=0;
 const writes=[];
 const groupHandler=async route=>{
  if(route.request().method()!=="GET")throw Error("A tela de grupos deve continuar somente leitura");
  const url=new URL(route.request().url());
  if(groupFailure)return route.fulfill({status:502,json:{error:"Fixture: conexão do grupo indisponível"}});
  if(url.searchParams.has("id")){groupReads++;return route.fulfill({json:{messages:[{id:"mensagem-compacta",at:Date.UTC(2026,11,30,15,35)/1000,author:"Participante fictício",text:"Áudio"}]}});}
  return route.fulfill({json:{groups}});
 };
 const mailHandler=async route=>{
  const req=route.request(),url=new URL(req.url());
  if(req.method()!=="GET"){
   const payload=req.postDataJSON();writes.push(payload);
   if(payload.action!=="draft")throw Error("A fixture não pode enviar e-mail");
   return route.fulfill({json:{saved:true}});
  }
  if(url.searchParams.has("accounts"))return route.fulfill({json:{accounts:[account]}});
  if(url.searchParams.has("watch"))return route.fulfill({json:{accounts:[account],markers:[],inbox:{items:[],connected:1,unavailable:0,state:"ready"}}});
  if(url.searchParams.has("folders"))return route.fulfill({json:{folders:["inbox","sent","drafts","junk","trash","archive"]}});
  if(url.searchParams.has("signature"))return route.fulfill({json:{signature:"Assinatura fictícia"}});
  if(url.searchParams.has("attachment"))return route.fulfill({contentType:"audio/wav",body:wav});
  if(url.searchParams.has("uid"))return route.fulfill({json:{connected:true,subject:"Assunto compacto 1",from:entries[0].from,to:account.address,recipient:"contato@example.invalid",text:"Corpo fictício com anexo de áudio",attachments:["audio.wav"],attachmentList:[{name:"audio.wav",index:0,bytes:wav.length,kind:"file"}]}});
  return route.fulfill({json:{connected:true,accounts:[account],accountId:account.id,validity:"123",folder:url.searchParams.get("folder")||"inbox",messages:url.searchParams.get("folder")&&url.searchParams.get("folder")!=="inbox"?[]:entries}});
 };
 await page.route(groupUrl,groupHandler);await page.route(mailUrl,mailHandler);
 try{
  await page.setViewportSize({width:1363,height:936});
  await page.reload();
  await page.getByRole("button",{name:"Grupos",exact:true}).click();
  const region=page.getByRole("region",{name:"Grupos de WhatsApp",exact:true});
  const list=region.getByRole("complementary",{name:"Lista de grupos",exact:true});
  const first=list.getByRole("button",{name:"GRUPO COMPACTO 1",exact:true});
  await first.waitFor();
  assert.equal(await list.getByRole("button",{name:/GRUPO COMPACTO \d+/}).count(),50);
  for(const [width,height] of [[320,740],[390,844],[430,932],[1280,720],[1363,936]]){
   await page.setViewportSize({width,height});
   assert.ok(await first.evaluate(el=>{const r=el.getBoundingClientRect();return r.right<=innerWidth+1&&r.height<=75&&r.height>=44;}),"Linha de grupo compacta e clicável");
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Grupo sem overflow horizontal");
  }
  await page.setViewportSize({width:390,height:844});
  await first.click();
  await region.getByRole("log").getByText("Áudio",{exact:true}).waitFor();
  assert.equal(groupReads,1);
  await region.getByRole("button",{name:"Voltar aos grupos",exact:true}).click();
  assert.match(await first.innerText(),/Áudio/);
  await list.getByRole("searchbox",{name:"Buscar grupo",exact:true}).fill("inexistente");
  await list.getByText("Nenhum grupo encontrado.",{exact:true}).waitFor();
  await list.getByRole("searchbox",{name:"Buscar grupo",exact:true}).fill("");
  groupFailure=true;await list.getByRole("button",{name:"Atualizar grupos",exact:true}).click();
  await list.getByRole("alert").waitFor();groupFailure=false;
  await list.getByRole("button",{name:"Tentar novamente",exact:true}).click();await first.waitFor();
  await page.setViewportSize({width:1363,height:936});
  await page.getByRole("button",{name:"E-mail",exact:true}).click();
  const mail=page.getByRole("region",{name:"Webmail Locaweb",exact:true});
  await mail.getByRole("button",{name:account.address,exact:true}).waitFor();
  const sender=mail.getByRole("button",{name:/Contato fictício 1\s+Assunto compacto 1(?:\D|$)/}).first();
  await sender.waitFor();
  const folders=mail.getByRole("navigation",{name:"Pastas do e-mail",exact:true});
  assert.equal(await mail.getByRole("button",{name:/Contato fictício \d+\s+Assunto compacto/}).count(),50);
  for(const [width,height] of [[320,740],[390,844],[430,932],[1280,720],[1363,936]]){
   await page.setViewportSize({width,height});
   assert.ok(await sender.evaluate(el=>{const r=el.getBoundingClientRect();return r.right<=innerWidth+1&&r.height<=85&&r.height>=44;}),"Linha de e-mail compacta");
   assert.ok(await folders.evaluate(el=>el.scrollWidth<=el.clientWidth+1),"Pastas sem transbordamento");
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"E-mail sem overflow horizontal");
  }
  await page.setViewportSize({width:390,height:844});
  await mail.locator('summary[aria-label="Filtros e IA"]').click();
  await mail.getByLabel("Somente não lidos",{exact:true}).waitFor({state:"visible"});
  await mail.locator('summary[aria-label="Filtros e IA"]').click();
  await sender.click();
  await mail.getByRole("heading",{name:"Assunto compacto 1",exact:true}).waitFor();
  assert.equal(await folders.isVisible(),false,"Leitor mobile não compete com as pastas");
  await mail.getByRole("button",{name:"Abrir anexo: audio.wav",exact:true}).click();
  const dialog=mail.getByRole("dialog",{name:"audio.wav",exact:true});
  await dialog.locator("audio[controls]").waitFor();
  assert.ok(await dialog.locator("audio[controls]").evaluate(el=>el.getBoundingClientRect().height>=44),"Reprodutor de áudio com área de toque visível");
  await dialog.getByRole("link",{name:"Baixar arquivo",exact:true}).waitFor();
  await dialog.getByRole("button",{name:"Fechar anexo",exact:true}).click();
  await mail.getByRole("button",{name:"Voltar à pasta",exact:true}).click();
  await folders.getByRole("button",{name:"Novo e-mail",exact:true}).click();
  const form=mail.getByRole("form",{name:"Novo e-mail",exact:true});
  await form.getByLabel("Assunto",{exact:true}).fill("Rascunho compacto");
  await form.getByLabel("Mensagem",{exact:true}).fill("Mensagem fictícia; não enviar.");
  await form.getByLabel("Para",{exact:true}).fill("invalid");
  await form.getByRole("button",{name:"Salvar rascunho",exact:true}).click();
  await form.getByRole("alert").waitFor();assert.equal(writes.length,0);
  await form.getByLabel("Para",{exact:true}).fill("teste@example.invalid");
  await form.locator('input[type="file"]').setInputFiles({name:"teste.txt",mimeType:"text/plain",buffer:Buffer.from("fixture")});
  await form.getByRole("button",{name:"Remover teste.txt",exact:true}).waitFor();
  await page.setViewportSize({width:320,height:740});
  assert.equal(await form.getByLabel("Mensagem",{exact:true}).inputValue(),"Mensagem fictícia; não enviar.");
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await form.getByRole("button",{name:"Salvar rascunho",exact:true}).click();
  await mail.getByText("Rascunho salvo na hospedagem.",{exact:true}).waitFor();
  assert.equal(writes.length,1);assert.equal(writes[0].action,"draft");assert.equal(writes[0].attachments[0].name,"teste.txt");
  console.log("AUDIT_CHANNELS_COMPACT_GROUP_MAIL_PASS");
 }finally{
  await page.unroute(groupUrl,groupHandler);await page.unroute(mailUrl,mailHandler);
  await page.setViewportSize({width:1366,height:900});
 }
}
