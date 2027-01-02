// Browser regression with fictional customer data. No remote services or writes.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
import {mkdir} from "node:fs/promises";
const base="http://127.0.0.1:3107";
const companyId="audit-3-fixture",date=new Date().toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"});
const example={client:"Prefeitura fictícia",unit:"UBS FICTÍCIA",customerHistoryGroup:"1",service:"Manutenção fictícia",tech:"Técnico fictício",date,time:"13:00",address:"Rua Fictícia 50",status:"Agendada",equipmentIds:[],checkInAt:"",fieldVersion:0,diagnosis:"",executedService:"",mobileChecklist:{},evidence:{before:false,after:false,signature:false}};
const orders=[{...example,id:"#OS-TESTE-1"},{...example,id:"#OS-TESTE-2",unit:"GABINETE FICTÍCIO",time:"09:00"},{...example,id:"#OS-TESTE-3",customerHistoryGroup:"2",unit:"UNIDADE NÃO VINCULADA",time:"10:00"}];
const auth={authenticated:true,companyId,username:"fixture",displayName:"Operador fictício",role:"Administrador",permissions:["*"]};
const faq={id:"fixture-faq-a",topic:"Serviços",question:"Vocês fazem PMOC?",answer:"Sim, realizamos PMOC para empresas.",enabled:true};
let fingerprint=2166136261;for(const char of JSON.stringify([faq.id,faq.topic,faq.question,faq.answer])){fingerprint^=char.charCodeAt(0);fingerprint=Math.imul(fingerprint,16777619);}
const fixtureProfile={tone:"direto",serviceArea:"Mirassol",catalog:["PMOC"],departments:["Geral"],knowledgeGovernance:true,learnedFaqs:[{...faq,review:{version:1,reviewedAt:new Date().toISOString(),reviewedBy:"fixture",fingerprint:(fingerprint>>>0).toString(16).padStart(8,"0")}},{id:"fixture-faq-b",topic:"Região",question:"Vocês atendem em Mirassol?",answer:"Atendemos na região.",enabled:false}]};
const queue={companyId,actor:{username:"fixture",displayName:"Operador fictício",role:"Administrador",jobTitle:"Supervisor técnico",sectors:["Geral"],writeSectors:["Geral"],canWrite:true,admin:true},items:[],hasMore:false,nextOffset:0,history:[],settings:{companyId,revision:1,botEnabled:false,companyName:"EMPRESA FICTÍCIA",greeting:"",profile:fixtureProfile,quickReplies:[],flows:[{id:"fixture-flow",name:"Fluxo fictício",enabled:true,keywords:["teste"],matchMode:"any",sector:"Todos",response:"Resposta fictícia",targetSector:"Geral",targetStage:"Aguardando cliente",addTags:[]}]}};
const fixtureChat={companyId,channelId:"2",phone:"5511999990001",name:"CLIENTE FICTÍCIO",sector:"Geral",stage:"Em atendimento",assignee:"",revision:1,botPaused:true,optOut:false,requests:[],messages:[{id:"in-previous",direction:"in",text:"Dia anterior fictício",at:new Date(Date.now()-86400000).toISOString(),status:"accepted",origin:{accountNumber:"5511912345670",channel:"2",instance:"fixture"}},{id:"in-fictitious",direction:"in",text:"Mensagem fictícia sem envio",at:new Date().toISOString(),status:"accepted",origin:{accountNumber:"5511912345670",channel:"2",instance:"fixture"}}],updatedAt:new Date().toISOString()};
const mobile={connected:true,stateFound:true,mode:"operational",user:{displayName:"Operador fictício",role:"Administrador",scope:companyId+":fixture",manager:true,canEdit:false,canApprove:false,linkedEmployee:false},orders,summary:{today:3,inProgress:0,pending:3},lastReadAt:new Date().toISOString(),notice:"Fixture local",offlineAccessUntil:Date.now()+3600000};
const browser=await chromium.launch({headless:true});
await mkdir("/tmp/proar-layout-fixtures",{recursive:true});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},locale:"en-US",serviceWorkers:"block"});
 await context.addInitScript(()=>{localStorage.setItem("proar-mobile-theme","dark");localStorage.setItem("proar-chatdesk-theme","dark");localStorage.setItem("proar-system-theme","dark");});
 let groupAsk=0, crmAsk=0, crmVisualFixture=false, principalFixture=false, largeQueue=false, mailConnected=false, preferredExtraFixture=false, previewFixture=false, crmMarketingFixture=false;
 const readOnlyMutations=[], connectionLearningMutations=[];
 const checkedAt=new Date().toISOString(), primaryInbound=new Date(Date.now()-60000).toISOString(), secondaryInbound=new Date(Date.now()-3600000).toISOString();
 const operationalPreviews=[];
 const operationalContext={records:[],customers:[{id:"CLI-FICTICIO",name:"CLIENTE FICTÍCIO",phone:"11912345678",address:"Rua Fictícia 100"}],orders:[],technicians:[{id:"TEC-FICTICIO",name:"TÉCNICO FICTÍCIO"}],modules:[],capabilities:{customer:true,schedule:true,reschedule:true,confirmation:false}};
 const crmCards=[{key:"crm-1",phone:"5511999990001",customerName:"EMPRESA FICTÍCIA A",stage:"contact",source:"Site",accountLabel:"Principal fictício",service:"Higienização",originVerified:true},{key:"crm-2",phone:"5511999990002",customerName:"EMPRESA FICTÍCIA B",stage:"qualified",source:"Site",accountLabel:"Principal fictício",service:"Manutenção",originVerified:true},{key:"crm-3",phone:"5511999990003",customerName:"EMPRESA FICTÍCIA C",stage:"sent",source:"Site",accountLabel:"Principal fictício",service:"PMOC",originVerified:true}];
 const mailAccount={id:"a".repeat(24),address:"caixa-ficticia@example.invalid",persistence:"saved"};
 const mailEntries=Array.from({length:18},(_,i)=>({uid:i+1,from:"Remetente fictício "+(i+1),subject:"Assunto fictício "+(i+1),date:new Date(Date.UTC(2026,11,30,12,i)).toISOString(),unread:i%2===0}));
 let attendedRequested=0, fixtureAttended=false, primaryAttended=false, failDirect=false, extraNewInbound=false;
 const directCommands=[];
 let extraTask;const taskCommands=[];
 let lockRequested=0, fixtureAuthLocked=false;const fixtureLoginRequests=[];
 const principalChat={...fixtureChat,channelId:undefined,phone:"5511999990002",name:"CLIENTE PRINCIPAL FICTÍCIO",messages:fixtureChat.messages.map(m=>({...m,origin:{...m.origin,accountNumber:"5511912345678",channel:"principal"}}))};
 const shortcutWrites=[],shortcutCreated=new Set();
 let extraCrmStage="qualified", extraCrmSource="Não informada",extraCrmRevision=1;const extraCrmWrites=[],extraSourceWrites=[];const extraCrmKey="a".repeat(64);
 const previewBody="Mensagem útil sem repetir o operador";
 const previewSignature="*Operador Fictício - Polartech ❄️:*";
 const previewProjected=row=>previewFixture?{...row,name:"❄️ ANDRÉA",messages:[...row.messages,{id:"preview-signed",direction:"out",text:previewSignature+"\n"+previewBody,at:new Date().toISOString(),actor:"operador.ficticio",status:"accepted",origin:row.messages[0].origin}]}:row;
 const primaryProjected=()=>previewProjected(primaryAttended?{...principalChat,queueAttended:{at:new Date().toISOString(),by:"fixture",inboundId:"in-fictitious"}}:principalChat);
 const extraProjected=()=>{const row=fixtureAttended?{...fixtureChat,followUpTask:extraTask,queueAttended:{at:new Date().toISOString(),by:"fixture",inboundId:"in-fictitious"}}:{...fixtureChat,followUpTask:extraTask};return previewProjected(extraNewInbound?{...row,messages:[...row.messages,{...row.messages.at(-1),id:"in-new-fixture",text:"Nova mensagem fictícia",at:new Date().toISOString()}]}:row);};
 const syntheticQueue=(first)=>[first,...Array.from({length:49},(_,i)=>({...first,phone:"551188888"+String(i).padStart(4,"0"),name:"CLIENTE FICTÍCIO FILA "+String(i+2).padStart(2,"0"),updatedAt:new Date(Date.parse(checkedAt)-(i+1)*60000).toISOString(),messages:first.messages.map(m=>({...m,id:m.id+"-"+i}))}))];
 await context.route("**/*",async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==base)return route.abort();
  if(!url.pathname.startsWith("/api/"))return route.continue();
  if(url.pathname==="/api/auth"&&req.method()==="DELETE"){lockRequested++;fixtureAuthLocked=true;return route.fulfill({json:{authenticated:false}});}
  if(url.pathname==="/api/auth"&&req.method()==="POST"){fixtureLoginRequests.push(req.postDataJSON());return route.fulfill({status:401,json:{error:"Credencial fictícia recusada."}});}
  if(url.pathname==="/api/whatsapp/channels/2"&&req.method()==="POST"){
   const payload=req.postDataJSON();
   if(payload.action==="followUp"&&payload.phone===fixtureChat.phone){taskCommands.push(payload);assert.match(payload.text,/técnico fictício/);extraTask={id:payload.requestId,dueAt:payload.dueAt,note:payload.text,status:"Pendente",ownerUsername:"fixture",ownerName:"Operador fictício",createdAt:new Date().toISOString()};return route.fulfill({json:{saved:true}});}
   if(payload.action==="completeFollowUp"&&payload.phone===fixtureChat.phone&&payload.taskId===extraTask?.id){taskCommands.push(payload);extraTask={...extraTask,status:"Concluída",completedAt:new Date().toISOString(),completedBy:"fixture"};return route.fulfill({json:{saved:true}});}
   if(["markAttended","reopenAttended"].includes(payload.action)&&payload.phone===fixtureChat.phone&&payload.inboundId==="in-fictitious"){directCommands.push({channel:"2",...payload});if(failDirect)return route.fulfill({status:409,json:{error:"Chegou uma nova mensagem. Confira antes de concluir."}});attendedRequested++;fixtureAttended=payload.action==="markAttended";return route.fulfill({json:{saved:true}});}
  }
  if(req.method()==="POST"&&url.pathname==="/api/atendimento"){
   const payload=req.postDataJSON();if(["markAttended","reopenAttended"].includes(payload.action)&&payload.phone===principalChat.phone&&payload.inboundId==="in-fictitious"){directCommands.push({channel:"principal",...payload});if(failDirect)return route.fulfill({status:409,json:{error:"Chegou uma nova mensagem. Confira antes de concluir."}});primaryAttended=payload.action==="markAttended";return route.fulfill({json:{saved:true,item:primaryProjected()}});}
  }
  if(req.method()==="POST"&&url.pathname==="/api/atendimento/acoes"){
    const payload=req.postDataJSON();if(payload.review)throw Error("Fixture não deve executar operação");
    operationalPreviews.push(payload.command);
    return route.fulfill({json:{review:"REVISÃO-FICTÍCIA",kind:"schedule",summary:"Revisão fictícia de agendamento, não gravar."}});
  }
  if(url.pathname==="/api/atendimento/crm/numero"&&(req.method()==="GET"||req.postDataJSON()?.mode==="conversation")){
   const body=req.method()==="GET"?Object.fromEntries(url.searchParams):req.postDataJSON(),isPrimary=body.channel==="principal",expected=isPrimary?principalChat:fixtureChat,account=isPrimary?"5511912345678":"5511912345670",key=(isPrimary?"b":"c").repeat(64),budgetId="ORC-CRM-"+key.slice(0,24).toUpperCase();
   assert.equal(body.channel,isPrimary?"principal":"2");assert.equal(body.account,account);assert.equal(body.phone,expected.phone);
   const scope={companyId,scope:{channel:body.channel,accountNumber:account},phone:expected.phone};
   if(req.method()==="GET")return route.fulfill({json:{...scope,chatRevision:1,stateRevision:19,items:[{key,customerName:expected.name,service:"Instalação",stage:shortcutCreated.has(body.channel)?"draft":"qualified",canDraft:!shortcutCreated.has(body.channel),...(shortcutCreated.has(body.channel)?{budgetId}:{})}]}});
   assert.equal(body.key,key);assert.equal(body.action,"draft");assert.equal(body.chatRevision,1);assert.equal(body.stateRevision,19);shortcutWrites.push(body);shortcutCreated.add(body.channel);return route.fulfill({json:{...scope,saved:true,budgetId}});
  }
  if(url.pathname==="/api/atendimento/crm/numero"&&req.method()==="POST"){
   const body=req.postDataJSON();
   assert.equal(body.channel,"2");assert.equal(body.account,"5511912345670");assert.equal(body.phone,fixtureChat.phone);assert.equal(body.key,extraCrmKey);assert.equal(body.chatRevision,extraCrmRevision);
   if(body.action==="source"){assert.equal(body.source,"Instagram");assert.equal(body.stateRevision,7);extraSourceWrites.push(body);extraCrmSource=body.source;extraCrmRevision++;return route.fulfill({json:{companyId,scope:{channel:"2",accountNumber:"5511912345670"},phone:fixtureChat.phone,saved:true,source:extraCrmSource,message:"Origem do contato registrada. Orçamentos anteriores preservados."}});}
   if(extraCrmStage==="qualified"){assert.equal(body.action,"draft");assert.equal(body.stateRevision,7);extraCrmStage="approved";}
   else{assert.equal(extraCrmStage,"approved");assert.equal(body.action,"convert");assert.equal(body.budgetId,"ORC-FICTICIO");assert.equal(body.stateRevision,8);extraCrmStage="converted";}
   extraCrmWrites.push(body);
   return route.fulfill({json:{companyId,scope:{channel:"2",accountNumber:"5511912345670"},saved:true,budgetId:"ORC-FICTICIO",...(extraCrmStage==="converted"?{orderId:"OS-FICTICIA"}:{}),message:extraCrmStage==="converted"?"OS fictícia aberta sem agendamento.":"Rascunho fictício salvo sem preço."}});
  }
  if(req.method()!=="GET"){if(url.pathname.startsWith("/api/whatsapp/web")||["/api/atendimento/integracoes","/api/atendimento/recebimento","/api/atendimento/whatsapp-contas","/api/atendimento"].includes(url.pathname))connectionLearningMutations.push(url.pathname);if(url.pathname.startsWith("/api/atendimento/grupos")||url.pathname.startsWith("/api/atendimento/webmail"))readOnlyMutations.push(url.pathname);return route.fulfill({status:403,json:{error:"Fixture: writes disabled"}});}
  if(url.pathname==="/api/mobile/owner-attendance"){
   assert.ok(mobile.ownerSummary&&mobile.user.role==="Administrador");assert.equal(req.headers()["x-proar-company-id"],companyId);
   return route.fulfill({json:{companyId,checkedAt:new Date().toISOString(),queue:{available:true,complete:false,waiting:4,uniqueContacts:3,urgent:1,over30:2,slaUnknown:1,review:2,verified:50,channels:[{channel:"principal",numberSuffix:"2806",state:"partial",waiting:3,review:2,loaded:30},{channel:"2",numberSuffix:"6274",state:"complete",waiting:1,review:0,loaded:20}]},satisfaction:{available:true,complete:true,month:date.slice(0,7),review:0,count:2,average:8.5,score:50},coverage:{available:true,complete:true,month:date.slice(0,7),review:0,completed:4,enabled:2,answered:1,coveragePct:50,responsePct:50}}});
  }
  if(url.pathname==="/api/mobile/bootstrap")return route.fulfill({json:mobile});
  // An invalid successful response from an auxiliary service must not crash the whole Mobile.
  if(url.pathname==="/api/work-routes")return route.fulfill({json:{}});
  if(url.pathname==="/api/auth")return fixtureAuthLocked?route.fulfill({status:401,json:{authenticated:false}}):route.fulfill({json:auth});
  if(url.pathname==="/api/atendimento"){
   const entries=principalFixture?(largeQueue?syntheticQueue(primaryProjected()):[primaryProjected()]):[];
   if(url.searchParams.has("phone")&&principalFixture){
    const selected=entries.find(row=>row.phone===url.searchParams.get("phone"));
    return selected?route.fulfill({json:{chat:selected}}):route.fulfill({status:404,json:{error:"Conversa fictícia não encontrada."}});
   }
   return route.fulfill({json:principalFixture?{...queue,items:entries}:queue});
  }
  if(url.pathname==="/api/atendimento/fila"){
   assert.equal(req.method(),"GET");
   const channel=url.searchParams.get("channel"),depth=Number(url.searchParams.get("depth"));
   assert.ok([2,4].includes(depth));
   const deep={...fixtureChat,name:"CLIENTE ORÇAMENTO NA SEGUNDA PÁGINA",stage:"Orçamento",queueAttended:undefined,followUpTask:undefined,messages:[{id:"quote-fixture",direction:"out",actor:"fixture",status:"accepted",text:"Orçamento fictício enviado",at:new Date(Date.now()-86400000).toISOString()}]};
   const third={...deep,phone:"5511999999998",name:"CLIENTE OS NA TERCEIRA PÁGINA",stage:"Em atendimento",orderId:"OS-FICTICIA"};
   const items=channel==="2"?[...syntheticQueue(fixtureChat).slice(1).map(c=>({...c,queueAttended:undefined,followUpTask:undefined})),{...fixtureChat,phone:"5511999999997",name:"CLIENTE FILA 50"},deep,...(depth>=4?[third]:[])]:channel==="principal"?[principalChat]:[];
   return route.fulfill({json:{companyId,channel,items,pages:channel==="2"?(depth>=4?3:2):1,hasMore:channel==="2"&&depth===2,failed:false,unstable:false}});
  }
  if(url.pathname==="/api/atendimento/pendencias")return route.fulfill({json:{today:date,tomorrow:date,generatedAt:new Date().toISOString(),complete:true,recentConfirmed:true,queue:{waiting:9,unassigned:7,total:23,complete:true},queueScope:{label:"Geral fictício",accountNumber:"5511912345678",channel:"2"},conversations:{total:0,items:[]},quotes:{total:0,items:[]},visits:{total:0,items:[]}}});
  if(url.pathname==="/api/atendimento/whatsapp-contas")return route.fulfill({json:{accounts:[{channel:"principal",accountNumber:"5511912345678",label:"Geral"},{channel:"2",accountNumber:"5511912345670",label:"Geral secundário fictício",pilotStatus:"server_disabled"}],defaultAccountNumber:preferredExtraFixture?"5511912345670":"5511912345678"}});
  if(url.pathname==="/api/whatsapp/web")return route.fulfill({json:{configured:true,state:"open",accountNumber:"5511912345678",automationAvailable:true,automationEnabled:false}});
  if(url.pathname==="/api/atendimento/integracoes")return route.fulfill({json:{companyId,rows:[
    {channel:"principal",accountNumber:"5511912345678",connection:"open",webhook:"configured",lastInbound:primaryInbound,checkedAt,queueChecked:true,partial:false,unverifiedCount:0},
    {channel:"2",accountNumber:"5511912345670",connection:"open",webhook:"configured",lastInbound:secondaryInbound,checkedAt,queueChecked:true,partial:true,unverifiedCount:1},
    {channel:"3",conflict:true,connection:"open",webhook:"configured",lastInbound:null,checkedAt,queueChecked:false,partial:false,unverifiedCount:2},
    {channel:"4",connection:"not_configured",webhook:"unknown",lastInbound:null,checkedAt,queueChecked:false,partial:false,unverifiedCount:0}
  ]}});
  if(url.pathname==="/api/atendimento/recebimento")return route.fulfill({json:{connection:"open",webhook:"configured",lastInbound:primaryInbound,checkedAt,queueChecked:true,partial:false}});
  if(url.pathname==="/api/proar-internal-assistant")return route.fulfill({json:{companyId,username:"fixture"}});
  if(url.pathname==="/api/whatsapp/channels/2"){
   if(url.searchParams.has("profile"))return route.fulfill({json:{profile:{channelId:"2",name:"Geral secundário fictício",department:"Geral",revision:1}}});
   if(url.searchParams.has("connection"))return route.fulfill({json:{configured:true,state:"open",accountNumber:"5511912345670"}});
   const projected=extraProjected(),entries=largeQueue?syntheticQueue(projected):[projected];
   if(url.searchParams.has("phone")){
    const selected=entries.find(row=>row.phone===url.searchParams.get("phone"));
    return selected?route.fulfill({json:{chat:selected,canReply:true,canManage:true,canMarkAnswered:!selected.queueAttended}}):route.fulfill({status:404,json:{error:"Conversa fictícia não encontrada."}});
   }
   return route.fulfill({json:{items:entries,hasMore:false,nextOffset:0,visibleSectors:["Geral","Financeiro","Técnico","PMOC"]}});
  }
  if(url.pathname==="/api/atendimento/acoes"&&url.searchParams.has("contextPhone"))return route.fulfill({json:{context:{customer:{id:"CLI-UUID-FICTICIO",name:"CLIENTE FICTÍCIO",address:"Rua de Teste"},ambiguous:false,orderCount:0,equipmentCount:0,orders:[],upcoming:[],units:[],equipmentOptions:[],filteredOrderCount:0,equipment:[]}}});
  if(url.pathname==="/api/atendimento/acoes"&&url.searchParams.has("catalogQuery"))return route.fulfill({json:{catalog:[{id:"SRV-FIXTURE",name:"Instalação fictícia",kind:"Serviço",unit:"un",unitPrice:999,stock:null,quantity:1,priceRule:"Referência fictícia",total:999}],checkedAt:new Date().toISOString()}});
  if(url.pathname==="/api/atendimento/acoes")return route.fulfill({json:operationalContext});
  if(url.pathname==="/api/atendimento/grupos"){
   if(url.searchParams.has("id"))return route.fulfill({json:{messages:[{id:"grupo-msg-ficticia",at:Date.UTC(2026,11,30,15,35)/1000,author:"Participante fictício",text:"Mensagem de grupo fictícia"}]}});
   groupAsk++;
   if(groupAsk===1){await new Promise(resolve=>setTimeout(resolve,13500));try{await route.fulfill({json:{groups:[]}});}catch{};return;}
   return route.fulfill({json:{groups:[{id:"fixture-group",name:url.searchParams.get("channel")==="2"?"GRUPO COMERCIAL FICTÍCIO":"GRUPO FICTÍCIO"}]}});
  }
  if(url.pathname==="/api/atendimento/webmail"){
   const accounts=mailConnected?[mailAccount]:[];
   if(url.searchParams.has("health"))return route.fulfill({json:{companyId,rows:[]}});
   if(url.searchParams.has("accounts"))return route.fulfill({json:{accounts}});
   if(url.searchParams.has("watch"))return route.fulfill({json:{accounts,markers:[],inbox:{items:[],connected:accounts.length,unavailable:0,state:"ready"}}});
   if(url.searchParams.has("folders"))return route.fulfill({json:{folders:["inbox","sent","drafts","junk","trash","archive"]}});
   if(url.searchParams.has("signature"))return route.fulfill({json:{signature:"Assinatura fictícia"}});
   if(url.searchParams.has("uid"))return route.fulfill({json:{connected:true,subject:"Assunto fictício 1",from:mailEntries[0].from,to:mailAccount.address,recipient:"remetente@example.invalid",text:"Corpo de e-mail fictício",attachments:[]}});
   return route.fulfill({json:{connected:mailConnected,accounts,accountId:mailConnected?mailAccount.id:"",validity:"123",folder:url.searchParams.get("folder")||"inbox",messages:url.searchParams.get("folder")&&url.searchParams.get("folder")!=="inbox"?[]:mailEntries}});
  }
  if(url.pathname==="/api/atendimento/prospeccao/pesquisas"){
   const plan={id:"fixture-plan",name:"Pesquisa fictícia",segment:"Clínicas odontológicas",city:"Mirassol - SP",radius:60,limit:25,service:"PMOC",email:true,whatsapp:false,draft:"",leads:[],createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),updatedBy:"fixture"};
   return route.fulfill({json:{revision:1,plans:[plan,{...plan,id:"fixture-empty-name",name:" "}]}});
  }
  if(url.pathname==="/api/atendimento/crm"){
   if(url.searchParams.get("report")==="conversion"&&crmMarketingFixture){
    return route.fulfill({json:{companyId,checkedAt:new Date().toISOString(),revision:7,report:{crmQuotes:3,excluded:0,unpriced:1,converted:2,withOrder:2,withSale:0,withBoth:0,unlinkedConvertedStatus:0,ambiguousLinks:0,closedWithoutLink:0,openWithoutLink:1,quotedCents:15000,convertedQuotedCents:15000,conversionRate:2/3,byService:[{service:"Instalação",quotes:3,converted:2}],attributionReview:0,byAcquisitionSource:[{source:"Instagram",quotes:2,converted:2,unpriced:1,unpricedConverted:1,convertedQuotedCents:15000,customersWithConversion:1,cacCents:null},{source:"Não informada",quotes:1,converted:0,unpriced:0,unpricedConverted:0,convertedQuotedCents:0,customersWithConversion:0,cacCents:null}]},receiptAttribution:{month:date.slice(0,7),available:true,complete:false,review:1,unattributedReceiptReview:0,rows:[{source:"Instagram",receivedCents:25000,receiptEvents:1,verifiedConversions:1,review:1,costCents:10000,costStatus:"Valor conferido"}]}}});
   }

   if(url.searchParams.get("report")==="unified"){
    const depth=Number(url.searchParams.get("depth"));
    const common={phone:fixtureChat.phone,customerId:"CLI-FICTICIO",customerName:"CLIENTE CRM CONSOLIDADO",service:"Instalação",stage:"converted",originVerified:true,budgetId:"ORC-FICTICIO",orderId:"OS-FICTICIA",value:150};
    return route.fulfill({json:{companyId,depth,channels:[{channel:"principal",accountNumber:"5511912345678",state:"complete",visibleChats:1,reviewCount:0},{channel:"2",accountNumber:"5511912345670",state:depth===2?"partial":"complete",visibleChats:2,reviewCount:1}],items:[{...common,key:"a",channel:"principal",accountNumber:"5511912345678"},{...common,key:"b",channel:"2",accountNumber:"5511912345670"},{key:"c",channel:"2",accountNumber:"5511912345670",phone:"5511999990003",customerId:null,customerName:"CLIENTE DO GERAL FICTÍCIO",service:"Higienização",stage:"contact",originVerified:true},{key:"staffReview",channel:"2",accountNumber:"5511912345670",phone:fixtureChat.phone,customerId:"CLI-REVIEW",customerName:"PROPOSTA PARA REVISÃO",service:"Higienização",stage:"sent",originVerified:true,budgetId:"ORC-REVISAO",staffQuoteReview:{dueAt:new Date(Date.now()-3600000).toISOString(),review:"link-and-consent"}}]}});
   }

   if(url.searchParams.get("report")==="additional"){
    assert.equal(req.method(),"GET");
    assert.equal(url.searchParams.get("channel"),"2");assert.equal(url.searchParams.get("account"),"5511912345670");
    return route.fulfill({json:{companyId,scope:{channel:"2",accountNumber:"5511912345670"},stateRevision:extraCrmStage==="qualified"?7:extraCrmStage==="approved"?8:9,items:[{key:"2:fixture",phone:fixtureChat.phone,customerName:"CLIENTE CRM SECUNDÁRIO",service:"Instalação",stage:extraCrmStage,source:extraCrmSource,canSource:true,optOut:false,actionKey:extraCrmKey,chatRevision:extraCrmRevision,canDraft:extraCrmStage==="qualified",canConvert:extraCrmStage==="approved",...(extraCrmStage!=="qualified"?{budgetId:"ORC-FICTICIO",value:150}:{}),...(extraCrmStage==="converted"?{orderId:"OS-FICTICIA"}:{})}],reviewCount:1,hasMore:false,nextOffset:1}});
   }
   if(url.searchParams.get("report")==="pipeline"){
    const filtered=url.searchParams.get("source")==="Site";
    return route.fulfill({json:{companyId,scope:{channel:"principal",accountNumber:"5511912345678"},summary:{total:filtered?3:43,active:filtered?2:35,sent:1,completed:1,valueCents:123456,complete:!filtered,visibleChats:41}}});
   }
   crmAsk++;
   if(crmAsk===1){await new Promise(resolve=>setTimeout(resolve,9300));try{await route.fulfill({json:{companyId,reportAllowed:false,items:[],capabilities:{draft:false,convert:false,source:false},hasMore:false,nextOffset:0}});}catch{};return;}
   return route.fulfill({json:{companyId,reportAllowed:crmMarketingFixture,items:crmVisualFixture?crmCards:[],capabilities:{draft:false,convert:false,source:false},hasMore:false,nextOffset:0}});

  }
  if(url.pathname==="/api/atendimento/ia-homologacao")return route.fulfill({json:{rows:[{id:"SRV-TESTE",name:"Serviço fictício",active:true,price:180,selectable:true,bookingReady:false,duration:null,blockReason:null}]}});
  // Unknown endpoints are unavailable, not a successful response with an invalid schema.
  return route.fulfill({status:503,json:{error:"Fixture: integration unavailable"}});
 });
 const page=await context.newPage();
 page.on("pageerror",error=>console.error("AUDIT_BROWSER_PAGE_ERROR",error.stack||error.message));
 async function fillsRight(loc,width,context,maxGap=20){
  await loc.waitFor({state:"visible"});
  const box=await loc.boundingBox();
  assert.ok(box&&box.width>0&&box.x>=-1&&box.x+box.width<=width+1&&width-(box.x+box.width)<=maxGap,context+" "+JSON.stringify({viewport:width,box,gap:box?width-box.x-box.width:null}));
  return box;
 }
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
 try{
  mobile.ownerSummary={today:date,os:{today:3,overdue:7,completedToday:1,completedUndated:3,unassigned:2},finance:{available:true,ledgerAvailable:true,revenueCents:70000,revenueCount:1,receivedCents:25000,receiptEvents:1,receivableCents:45000,receivableCount:1,review:2,receiptReview:1},quotes:{available:true,won:1,lost:0,review:1}};
  const upcomingFixture={...example,id:"#OS-PROXIMA-FICTICIA",customerHistoryGroup:"future",date:new Date(Date.now()+2*86400000).toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"})};
  const overdueFixture={...example,id:"#OS-ATRASADA-FICTICIA",customerHistoryGroup:"past",status:"Em andamento",date:new Date(Date.now()-2*86400000).toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"})};
  orders.push(upcomingFixture,overdueFixture);
  await page.goto(base+"/mobile");
  await page.getByText("Painel do gestor · financeiro, operação e atendimento",{exact:true}).click();
  const ownerPanel=page.getByRole("region",{name:"Painel do gestor",exact:true});
  await ownerPanel.waitFor();
  assert.match(await ownerPanel.innerText(),/R\$\s*700,00/);
  assert.match(await ownerPanel.innerText(),/R\$\s*250,00/);
  assert.match(await ownerPanel.innerText(),/R\$\s*450,00/);
  assert.match(await ownerPanel.innerText(),/Base parcial/);
  const ownerAttendance=ownerPanel.getByRole("region",{name:"Atendimento e satisfação do gestor"});
  await ownerAttendance.getByText("Conversas sem resposta humana",{exact:true}).waitFor();
  assert.match(await ownerAttendance.innerText(),/4\s*Conversas sem resposta humana/);
  assert.match(await ownerAttendance.innerText(),/3\s*Contatos distintos em espera/);
  assert.match(await ownerAttendance.innerText(),/Fila parcial/);
  assert.match(await ownerAttendance.innerText(),/8,5\/10/);
  assert.match(await ownerAttendance.innerText(),/4\s*OS concluídas com data comprovada/);
  assert.match(await ownerAttendance.innerText(),/50%\s*Taxa de resposta das pesquisas habilitadas/);
  await ownerAttendance.getByText("Consulta por número",{exact:true}).click();
  assert.match(await ownerAttendance.innerText(),/Final 2806: 3 aguardando/);
  assert.match(await ownerAttendance.innerText(),/Final 6274: 1 aguardando/);
  await ownerAttendance.getByText("Consulta por número",{exact:true}).click();
  console.log("AUDIT_MOBILE_OWNER_ATTENDANCE_PASS");
  const fieldAssistant=page.locator("#proar-header-assistant-dock").getByRole("button",{name:"Abrir ProAR IA",exact:true});
  await fieldAssistant.waitFor({state:"visible"});
  const fieldNav=page.getByRole("navigation",{name:"Navegação ProAR Mobile"});
  for(const width of [320,390,430]){
    await page.setViewportSize({width,height:844});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    const launcherBox=await fieldAssistant.boundingBox(),navBox=await fieldNav.boundingBox();
    assert.ok(launcherBox&&navBox&&launcherBox.y+launcherBox.height<=navBox.y,"Assistente não pode cobrir o menu inferior");
    assert.ok(launcherBox.x>=0&&launcherBox.x+launcherBox.width<=width+1,"Botão IA deve caber na tela");
    assert.equal(await page.locator(".proar-assistant-float").getByRole("button",{name:"Abrir ProAR IA",exact:true}).count(),0,"Sem botão flutuante duplicado");
  }
  await fieldAssistant.click();
  const fieldDialog=page.getByRole("dialog",{name:"ProAR IA",exact:true});
  await fieldDialog.waitFor({state:"visible"});
  const dialogBox=await fieldDialog.boundingBox(),navBox=await fieldNav.boundingBox();
  assert.ok(dialogBox.x>=0&&dialogBox.x+dialogBox.width<=431&&dialogBox.y>=0&&dialogBox.y+dialogBox.height<=navBox.y+1,"Painel IA deve respeitar a navegação móvel");
  await fieldDialog.getByRole("button",{name:"Fechar assistente",exact:true}).click();
  await fieldAssistant.waitFor({state:"visible"});
  console.log("AUDIT_FIELD_ASSISTANT_DOCK_PASS");
  // Bright-sun mode must preserve semantic colors and fixed mobile navigation.
  await page.getByRole("button",{name:"Ativar modo sol forte",exact:true}).click();
  await readable(ownerAttendance.getByText(/Fila parcial/));
  await readable(page.getByRole("button",{name:"Abrir atendimento",exact:true}));
  for(const width of [320,360,390,430,1280]){
   await page.setViewportSize({width,height:844});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   const btn=await fieldAssistant.boundingBox(),bar=await fieldNav.boundingBox();
   assert.ok(btn&&btn.width>=44&&btn.height>=44);
   assert.ok(bar&&Math.abs(bar.y+bar.height-844)<=2,"Navegação fixa no rodapé");
  }
  await fieldNav.getByRole("button",{name:"Central",exact:true}).click();
  await fieldNav.locator('[aria-current="page"]').filter({hasText:"Central"}).waitFor();
  await fieldNav.getByRole("button",{name:"Acervo",exact:true}).click();
  await fieldNav.locator('[aria-current="page"]').filter({hasText:"Acervo"}).waitFor();
  assert.equal(await fieldNav.locator('[aria-current="page"]').count(),1);
  assert.equal(await fieldNav.getByRole("button",{name:"Acervo",exact:true}).getAttribute("aria-current"),"page");
  const search=page.getByRole("searchbox",{name:"Buscar no Acervo Técnico"});
  await search.waitFor();
  assert.equal(await search.evaluate(el=>getComputedStyle(el).borderTopWidth),"0px");
  await search.fill("Gree E4");
  await readable(page.getByRole("button",{name:"Consultar",exact:true}));
  await fieldNav.getByRole("button",{name:"Ordens",exact:true}).click();
  const scheduled=page.getByText("Agendada",{exact:true}).first();
  await scheduled.waitFor();await readable(scheduled);
  const more=page.getByRole("button",{name:"Mais filtros",exact:true});
  await more.click();await page.getByRole("button",{name:"Menos filtros",exact:true}).waitFor();assert.equal(await page.getByRole("button",{name:"Menos filtros",exact:true}).getAttribute("aria-expanded"),"true");
  await page.getByRole("button",{name:"Menos filtros",exact:true}).click();
  await page.getByRole("button",{name:/^Atrasadas/}).click();
  const overdueCard=page.getByRole("button",{name:/Consultar #OS-ATRASADA-FICTICIA/});
  await overdueCard.waitFor();await readable(overdueCard.getByText("Atrasada",{exact:true}));
  await overdueCard.click();
  const detailLate=page.getByText("Atrasada",{exact:true});
  await detailLate.waitFor();await readable(detailLate);
  await page.getByRole("button",{name:"Voltar",exact:true}).click();
  await fieldNav.getByRole("button",{name:"Início",exact:true}).click();
  await fieldNav.locator('[aria-current="page"]').filter({hasText:"Início"}).waitFor();
  assert.equal(await fieldNav.locator('[aria-current="page"]').count(),1);
  await page.getByRole("button",{name:"Desativar modo sol forte",exact:true}).click();
  await page.setViewportSize({width:430,height:844});
  console.log("AUDIT_MOBILE_SUNLIGHT_LAYOUT_PASS");
  // React preserves the previously visited view offscreen. Exactly one field control may be visible.
  const fieldOps=page.locator("[data-field-operations]:visible");
  const fieldOpsSummary=fieldOps.locator(":scope > summary").filter({hasText:"Ponto, jornada e sincronização"});
  const fieldSync=fieldOps.getByText(/limite de 8 horas e da sessão/);
  await fieldOpsSummary.waitFor({state:"visible"});
  assert.equal(await fieldOps.count(),1,"Apenas um controle de campo visível");
  for(const width of [320,390,430]){
    await page.setViewportSize({width,height:844});
    const box=await fieldOpsSummary.boundingBox();
    assert.ok(box&&box.height>=44&&box.height<=64&&box.x>=0&&box.x+box.width<=width+1,"Controles de campo compactos e acessíveis");
    assert.equal(await fieldOps.getAttribute("open"),null);
    assert.equal(await fieldSync.isVisible(),false,"Aviso rotineiro não deve ocupar toda a tela");
    const colors=await fieldNav.locator("button").evaluateAll(buttons=>buttons.map(button=>({active:button.getAttribute("aria-current")==="page",icon:getComputedStyle(button.querySelector("svg")).color,label:getComputedStyle(button).color})));
    assert.equal(colors.length,6);
    assert.equal(colors.filter(c=>c.active).length,1);
    assert.equal(new Set(colors.filter(c=>!c.active).map(c=>c.icon)).size,1,"Ícones inativos devem compartilhar uma cor neutra");
    assert.notEqual(colors.find(c=>c.active).icon,colors.find(c=>!c.active).icon,"Aba selecionada precisa de destaque");
  }
  await fieldOpsSummary.click();
  await fieldOps.getByRole("region",{name:"Ponto e jornada",exact:true}).waitFor({state:"visible"});
  await fieldSync.waitFor({state:"visible"});
  await fieldOps.getByText("Acompanhamento de rota • GPS informado e visível",{exact:true}).waitFor({state:"visible"});
  await fieldOps.getByRole("button",{name:"Central de sincronização • pacote offline e rascunhos",exact:true}).waitFor({state:"visible"});
  await fieldOpsSummary.click();
  await context.setOffline(true);
  try {
    const warning=page.getByText(/^Sem conexão\. Você pode preencher o rascunho da OS/);
    await warning.waitFor({state:"visible"});
    assert.equal(await fieldOps.getAttribute("open"),null,"Alerta de rede deve aparecer mesmo sem abrir controles");
  } finally { await context.setOffline(false); }
  await page.getByLabel("Conectado à internet e sincronizado",{exact:true}).waitFor({state:"visible"});
  console.log("AUDIT_FIELD_COMPACT_OPERATIONS_PASS");
  await page.screenshot({path:"/tmp/proar-layout-fixtures/mobile-owner-summary.png",fullPage:true});
  orders.splice(orders.indexOf(upcomingFixture),1);orders.splice(orders.indexOf(overdueFixture),1);
  delete mobile.ownerSummary;
  const managerBefore=mobile.user.manager,roleBefore=mobile.user.role;
  mobile.user.manager=false;mobile.user.role="Técnico";
  await page.goto(base+"/mobile");
  await page.getByRole("navigation",{name:"Navegação ProAR Mobile"}).waitFor();
  assert.equal(await ownerPanel.count(),0);
  mobile.user.manager=managerBefore;mobile.user.role=roleBefore;
  await page.setViewportSize({width:390,height:844});
  console.log("AUDIT_MOBILE_OWNER_SUMMARY_PASS");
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
  // Synthetic complete technical record: review billing without transmitting
  // a real closure, settlement or fiscal document.
  const fieldBefore={...orders[0]},canEditBefore=mobile.user.canEdit;
  Object.assign(orders[0],{checkInAt:new Date().toISOString(),status:"Em andamento",diagnosis:"Diagnóstico fictício",executedService:"Serviço realizado fictício",evidence:{before:true,after:true,equipmentLabel:true,signature:true},photoCounts:{before:1,after:1,equipmentLabel:1},billing:{scope:"direct",registeredAmount:700,reviewPending:false}});
  mobile.user.canEdit=true;
  await page.goto(base+"/mobile");
  await page.getByRole("navigation",{name:"Navegação ProAR Mobile"}).getByRole("button",{name:"Agenda",exact:true}).click();
  await page.getByRole("button",{name:/#OS-TESTE-1/}).first().click();
  await page.getByRole("button",{name:"Ativar modo sol forte",exact:true}).click();
  await readable(page.getByRole("button",{name:"Preparar check-out",exact:true}));
  await page.getByRole("button",{name:"Desativar modo sol forte",exact:true}).click();
  await page.getByRole("button",{name:"Preparar check-out",exact:true}).click();
  const fieldReview=page.getByRole("region",{name:"Revisar conclusão",exact:true});
  await fieldReview.waitFor();
  const fieldBillingSelect=fieldReview.getByRole("combobox",{name:"Conferência do valor",exact:true});assert.equal(await fieldBillingSelect.inputValue(),"review");
  await fieldBillingSelect.selectOption("confirmed");
  await fieldReview.getByRole("textbox",{name:"Valor acordado (R$)",exact:true}).fill("700,00");
  await fieldReview.getByRole("combobox",{name:"Forma prevista de pagamento",exact:true}).selectOption("Pix");
  assert.ok(await fieldReview.getByText("Informe apenas valor acordado com o cliente. Nenhum recebimento será confirmado nem nota emitida neste passo.",{exact:true}).isVisible());
  await fieldBillingSelect.selectOption("review");
  await fieldReview.getByRole("button",{name:"Voltar para editar",exact:true}).click();
  Object.assign(orders[0],fieldBefore);delete orders[0].billing;delete orders[0].photoCounts;mobile.user.canEdit=canEditBefore;
  console.log("AUDIT_FIELD_BILLING_REVIEW_PASS");
  await page.setViewportSize({width:1366,height:900});
  await page.goto(base+"/atendimento");
  await page.getByText("Supervisor técnico",{exact:true}).waitFor({state:"visible"});
  console.log("AUDIT_ATTENDANCE_JOB_TITLE_PASS");
  const empty=page.getByText("Sua fila está organizada",{exact:true});await empty.waitFor({timeout:15000});await readable(empty);
  const setup=page.getByRole("complementary",{name:"Caixa de entrada"}).getByRole("button",{name:"Configurar WhatsApp"});await readable(setup);
  const primarySummary=page.locator("[data-channel-inbox-summary]");
  await primarySummary.waitFor();
  assert.equal(await primarySummary.locator("article").count(),4);
  assert.ok(await primarySummary.evaluate(el=>[2,4].includes(getComputedStyle(el).gridTemplateColumns.split(" ").length)),"Os quatro indicadores devem usar 2 ou 4 colunas.");
  assert.ok(await page.locator("[data-channel-inbox-settings]").evaluate(el=>[...el.querySelectorAll("select")].every(input=>input.getBoundingClientRect().right<=el.getBoundingClientRect().right+1)));

  await page.getByRole("button",{name:"Ações no sistema",exact:true}).click();
  await page.getByRole("heading",{name:"Ações no sistema",level:1}).waitFor();
  await readable(page.getByText("AÇÕES REAIS NO PROAR",{exact:true}));
  const op=page.getByRole("region",{name:"Assistente operacional do sistema",exact:true});
  const opNav=op.getByRole("navigation",{name:"Áreas do assistente operacional",exact:true});
  await opNav.getByRole("button",{name:"Início",exact:true}).click();
  const actionSearch=op.getByRole("searchbox",{name:"Buscar ação no sistema"});
  await actionSearch.fill("reagendar");
  const rescheduleShortcut=op.getByRole("button",{name:/Reagendar OS existente/});
  await rescheduleShortcut.click();
  assert.equal(await op.getByLabel("O que deseja fazer?",{exact:true}).inputValue(),"reschedule","Atalho só deve preparar o formulário, sem executar operação");
  assert.equal(operationalPreviews.length,0);
  await opNav.getByRole("button",{name:"Início",exact:true}).click();
  await actionSearch.fill("termo inexistente");
  await op.getByText("Nenhuma ação encontrada. Tente outro termo.",{exact:true}).waitFor();
  await actionSearch.fill("");
  console.log("AUDIT_OPERATION_SHORTCUTS_PASS");
  await opNav.getByRole("button",{name:"Consulta comercial",exact:true}).click();
  await readable(op.getByText("CATÁLOGO • VALORES CADASTRADOS",{exact:true}));
  const commercial=op.getByRole("region",{name:"Consulta comercial e cotação",exact:true});
  await commercial.getByLabel("Produto ou serviço",{exact:true}).fill("Instalação fictícia");
  await commercial.getByRole("button",{name:"Consultar catálogo",exact:true}).click();
  await commercial.getByRole("button",{name:"Incluir na prévia",exact:true}).click();
  const commercialCopy=commercial.getByRole("button",{name:"Copiar prévia",exact:true});
  assert.ok(await commercialCopy.isDisabled(),"Preço cadastrado não pode liberar texto para cliente.");
  await commercial.getByLabel("Valor unitário confirmado (R$)",{exact:true}).fill("700,00");
  await commercial.getByLabel("Total Pix confirmado (opcional)",{exact:true}).fill("700,00");
  await commercial.getByLabel("Total no cartão confirmado (opcional)",{exact:true}).fill("750,00");
  await commercial.getByLabel("Parcelas",{exact:true}).selectOption("8");
  await commercial.getByLabel("Adicionais ou itens não inclusos (confirmados)",{exact:true}).fill("Ponto elétrico");
  assert.equal(await commercialCopy.isDisabled(),false);
  const quoteText=await commercial.getByLabel("Texto para conferir e enviar",{exact:true}).inputValue();
  assert.match(quoteText,/8x de R\$\s*93,75/);assert.match(quoteText,/Não incluso: Ponto elétrico/);assert.doesNotMatch(quoteText,/999,00/);
  assert.equal(operationalPreviews.length,0);
  await commercial.getByRole("button",{name:"Limpar prévia",exact:true}).click();
  console.log("AUDIT_COMMERCIAL_CONFIRMED_PRICE_PASS");
  await opNav.getByRole("button",{name:"Consultar sistema",exact:true}).click();
  const consult=op.locator("#operational-consulta");
  await consult.getByLabel("Buscar cliente ou agendamento",{exact:true}).fill("Cliente fictício");
  await consult.getByRole("button",{name:"Consultar sistema",exact:true}).click();
  await consult.getByRole("button",{name:"Agendar",exact:true}).click();
  const opForm=op.getByRole("form",{name:"Preparar cadastro ou agendamento",exact:true});
  assert.equal(await opForm.getByLabel("Cliente",{exact:true}).inputValue(),"CLI-FICTICIO");
  await opForm.getByLabel("Técnico",{exact:true}).selectOption("TEC-FICTICIO");
  await opForm.getByLabel("Data",{exact:true}).fill("05/01/2027");
  await opForm.getByLabel("Horário de Brasília",{exact:true}).fill("09:00");
  await opForm.getByLabel("Serviço",{exact:true}).fill("Higienização fictícia");
  for(const [width,height] of [[1366,900],[1280,720],[430,932],[390,844],[320,720]]){
    await page.setViewportSize({width,height});
    assert.ok(await opForm.isVisible());
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await opNav.getByRole("button",{name:"Agendar por áudio",exact:true}).click();
    const voice=op.getByLabel("Transcrição para revisar",{exact:true});
    await voice.fill("Relato fictício sem uso do microfone");
    await opNav.getByRole("button",{name:"Cadastro e agenda",exact:true}).click();
    assert.equal(await opForm.getByLabel("Data",{exact:true}).inputValue(),"05/01/2027");
    assert.equal(await opForm.getByLabel("Horário de Brasília",{exact:true}).inputValue(),"09:00");
    assert.equal(await opForm.getByLabel("Serviço",{exact:true}).inputValue(),"Higienização fictícia");
  }
  await page.setViewportSize({width:1366,height:900});
  await opForm.getByRole("button",{name:"Preparar ação",exact:true}).click();
  const review=op.getByRole("region",{name:"Revisão da ação",exact:true});
  await review.getByText("Revisão fictícia de agendamento, não gravar.",{exact:true}).waitFor();
  assert.equal(operationalPreviews.length,1);
  assert.match(operationalPreviews[0],/agendar .*2027-01-05.*09:00/);
  await review.getByRole("button",{name:"Descartar",exact:true}).click();
  console.log("AUDIT_OPERATION_WORKBENCH_PASS");
  console.log("AUDIT_ATTENDANCE_CONTRAST_PASS");
  await page.getByRole("button",{name:"Prospecção IA",exact:true}).click();
  const researchTab=page.getByRole("tab",{name:"Pesquisas",exact:true});
  await researchTab.waitFor();assert.equal(await researchTab.getAttribute("aria-selected"),"true");
  const researchPanel=page.getByRole("tabpanel",{name:"Pesquisas",exact:true});
  await researchPanel.getByText("Pesquisas salvas 1",{exact:true}).waitFor();
  await researchPanel.getByText(/registro\(s\) sem nome/).waitFor();
  const portfolioTitle=researchPanel.getByRole("button",{name:/Carteira consolidada/});
  await portfolioTitle.waitFor();
  assert.ok(await portfolioTitle.evaluate(el=>{const svg=el.querySelector("svg").getBoundingClientRect(),name=el.querySelector("b").getBoundingClientRect(),count=el.querySelector("span").getBoundingClientRect();return getComputedStyle(el).display==="flex"&&svg.right<=name.left&&name.right<=count.left&&Math.abs(name.y-count.y)<10;}),"Carteira consolidada deve apresentar ícone, título e total na mesma linha.");
  assert.equal(await portfolioTitle.getAttribute("aria-expanded"),"false");
  await portfolioTitle.click();assert.equal(await portfolioTitle.getAttribute("aria-expanded"),"true");
  await researchPanel.getByRole("group",{name:"Filtrar carteira comercial"}).waitFor({state:"visible"});
  await portfolioTitle.click();assert.equal(await portfolioTitle.getAttribute("aria-expanded"),"false");

  assert.ok(await researchPanel.locator("details:visible > summary").evaluateAll(els=>els.every(el=>Boolean(el.textContent.trim()))),"A biblioteca não pode renderizar acordeão sem título");
  await page.getByRole("tab",{name:"Radar comercial",exact:true}).click();
  const radarPanel=page.getByRole("tabpanel",{name:"Radar comercial",exact:true});
  await radarPanel.getByRole("heading",{name:"Radar comercial",exact:true}).waitFor();
  assert.equal(await researchPanel.isVisible(),false);
  assert.equal(await page.getByRole("tab",{name:"Radar comercial",exact:true}).getAttribute("aria-selected"),"true");
  await researchTab.click();assert.ok(await researchPanel.isVisible());
  console.log("AUDIT_PROSPECT_ACTIVE_TAB_PASS");
  await researchPanel.getByText("Pesquisas salvas 1",{exact:true}).click();
  await researchPanel.getByRole("button",{name:"Abrir",exact:true}).click();
  const draftBar=page.getByRole("region",{name:"Rascunho da pesquisa",exact:true});
  await draftBar.getByLabel("Nome da pesquisa",{exact:true}).waitFor();
  assert.equal(await draftBar.getByLabel("Nome da pesquisa",{exact:true}).inputValue(),"Pesquisa fictícia");
  await radarPanel.getByRole("button",{name:/Conferir empresas/}).click();
  const companies=page.getByRole("tabpanel",{name:"Empresas",exact:true});
  await companies.getByText("Adicionar empresa manualmente",{exact:true}).click();
  await companies.getByLabel("Empresa",{exact:true}).fill("EMPRESA NOVA FICTÍCIA");
  await companies.getByLabel("Município",{exact:true}).fill("Mirassol");
  await companies.getByLabel("Distância conferida (km)",{exact:true}).fill("12");
  await companies.getByLabel("Fonte da informação",{exact:true}).fill("Fonte fictícia informada");
  await companies.getByRole("button",{name:"Adicionar",exact:true}).click();
  await companies.getByRole("rowheader",{name:/EMPRESA NOVA FICTÍCIA/}).waitFor();
  for(const [width,height] of [[430,932],[390,844],[320,720]]){
    await page.setViewportSize({width,height});
    const row=companies.getByRole("row").filter({hasText:"EMPRESA NOVA FICTÍCIA"});
    const details=row.getByRole("button",{name:"Detalhes de EMPRESA NOVA FICTÍCIA",exact:true});
    await details.waitFor();
    assert.equal(await details.getAttribute("aria-expanded"),"false");
    assert.equal(await row.getByRole("combobox",{name:"Qualificação de EMPRESA NOVA FICTÍCIA",exact:true}).count(),0);
    await details.click();
    await row.getByRole("combobox",{name:"Qualificação de EMPRESA NOVA FICTÍCIA",exact:true}).waitFor();
    await details.click();
    assert.ok(await row.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1));
  }
  await page.setViewportSize({width:1366,height:900});
  const cadenceTab=page.getByRole("tab",{name:"Cadências",exact:true});
  await cadenceTab.click();
  const cadencePanel=page.getByRole("tabpanel",{name:"Cadências",exact:true});
  await cadencePanel.getByRole("button",{name:"Atualizar lista",exact:true}).waitFor();
  assert.equal(await companies.isVisible(),false);
  await page.getByRole("tab",{name:"Empresas",exact:true}).click();
  await companies.getByRole("rowheader",{name:/EMPRESA NOVA FICTÍCIA/}).waitFor();
  console.log("AUDIT_PROSPECT_COMPACT_ROWS_PASS");
  await companies.getByRole("button",{name:"Revisar abordagem",exact:true}).click();
  const approach=page.getByRole("tabpanel",{name:"Abordagem",exact:true});
  await approach.getByLabel("Mensagem da abordagem",{exact:true}).fill("Modelo fictício para revisão, não enviar.");
  assert.ok(await draftBar.getByRole("button",{name:"Salvar alterações",exact:true}).isEnabled());
  assert.ok(await draftBar.getByRole("button",{name:"Revisar campanha salva",exact:true}).isDisabled());
  for(const [width,height] of [[1366,900],[1280,720],[390,844]]){
    await page.setViewportSize({width,height});
    assert.ok(await draftBar.isVisible());
    const control=await draftBar.getByRole("button",{name:"Salvar alterações",exact:true}).boundingBox();
    assert.ok(control.x>=0&&control.x+control.width<=width+1);
    const overflowDetail=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,offenders:[...document.querySelectorAll("main *")].map(el=>({tag:el.tagName,cls:String(el.className),right:el.getBoundingClientRect().right,width:el.getBoundingClientRect().width})).filter(el=>el.width>0&&el.right>innerWidth+1).sort((a,b)=>b.right-a.right).slice(0,10)}));
    assert.ok(overflowDetail.scrollWidth<=overflowDetail.width+1,JSON.stringify(overflowDetail));
    await page.getByRole("tab",{name:"Radar comercial",exact:true}).click();
    assert.ok(await draftBar.getByText("Alterações ainda não salvas",{exact:true}).isVisible());
    await page.getByRole("tab",{name:"Abordagem",exact:true}).click();
    assert.equal(await approach.getByLabel("Mensagem da abordagem",{exact:true}).inputValue(),"Modelo fictício para revisão, não enviar.");
  }
  await page.setViewportSize({width:1366,height:900});
  await page.getByRole("button",{name:"Ativar tema claro",exact:true}).click();
  await page.locator('main[data-proar-appearance="light"]').waitFor();
  await readable(draftBar.getByText("Alterações ainda não salvas",{exact:true}));
  await page.getByRole("button",{name:"Ativar tema escuro",exact:true}).click();
  console.log("AUDIT_PROSPECT_WORKBENCH_PASS");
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
  await page.getByRole("button",{name:/^Fluxo fictício Geral/}).click();
  const ruleName=page.getByLabel("Nome do fluxo",{exact:true});
  await ruleName.fill("Fluxo em revisão fictício");
  const monitorButton=page.getByRole("button",{name:"Monitor de execução",exact:true});
  await monitorButton.click();
  await page.getByRole("region",{name:"Monitor ProAR IA",exact:true}).waitFor();
  assert.equal(await saveFlows.isVisible(),false);
  await page.getByRole("button",{name:"Fluxos de conversa",exact:true}).click();
  assert.equal(await ruleName.inputValue(),"Fluxo em revisão fictício");
  await ruleName.fill("Fluxo fictício");
  for(const [width,height] of [[1366,900],[1280,720],[390,844]]){
   await page.setViewportSize({width,height});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Automações sem rolagem horizontal da página");
   await saveFlows.click({trial:true});
  }
  await page.setViewportSize({width:1366,height:900});
  console.log("AUDIT_AUTOMATION_WORKBENCH_PASS");
  await page.getByRole("button",{name:"Assistente da empresa",exact:true}).click();
  const readiness=page.getByRole("region",{name:"ProAR IA por número"});
  const secondary=readiness.locator("article").filter({hasText:"Geral secundário fictício"});
  await secondary.waitFor();
  assert.match(await secondary.innerText(),/piloto deste canal ainda não está liberado/i);
  await readable(readiness.getByRole("button",{name:"Atualizar números",exact:true}),7);
  await readable(secondary.locator("[data-readiness-state]"));
  await page.getByRole("button",{name:"Ativar tema claro",exact:true}).click();
  await readable(readiness.getByRole("button",{name:"Atualizar números",exact:true}),7);
  await readable(secondary.locator("[data-readiness-state]"));
  await page.getByRole("button",{name:"Ativar tema escuro",exact:true}).click();
  console.log("AUDIT_IA_REFRESH_CONTRAST_PASS");
  const sections=page.getByRole("navigation",{name:"Seções do assistente",exact:true});
  const saveAssistant=page.getByRole("button",{name:"Salvar configuração da empresa",exact:true});
  await sections.getByRole("button",{name:"Regras e respostas",exact:true}).click();
  const greeting=page.getByLabel("Saudação opcional",{exact:true});
  await greeting.fill("Saudação fictícia não salva");
  await sections.getByRole("button",{name:"Serviços autorizados",exact:true}).click();
  await page.getByRole("region",{name:"Serviços permitidos à IA"}).getByText(/1 serviço\(s\) disponíveis no catálogo com preço elegível; 0 selecionado\(s\) para a IA/).waitFor();
  await sections.getByRole("button",{name:"Testes e piloto",exact:true}).click();
  await page.getByRole("region",{name:"Simular resposta por WhatsApp pessoal",exact:true}).waitFor();
  await sections.getByRole("button",{name:"Equipe e horários",exact:true}).click();
  await page.getByLabel("Segunda abertura",{exact:true}).waitFor();
  await sections.getByRole("button",{name:"Regras e respostas",exact:true}).click();
  assert.equal(await greeting.inputValue(),"Saudação fictícia não salva");
  await greeting.fill("");
  for(const [width,height] of [[1366,900],[1280,720],[390,844]]){
   await page.setViewportSize({width,height});
   for(const view of ["Monitoramento","Regras e respostas","Serviços autorizados","Equipe e horários","Testes e piloto","Aprendizado"]){
    await sections.getByRole("button",{name:view,exact:true}).click();
    const widths=await page.evaluate(()=>({window:innerWidth,document:document.documentElement.scrollWidth,offenders:Array.from(document.querySelectorAll("main *")).filter(el=>el.getBoundingClientRect().width>0&&el.getBoundingClientRect().right>innerWidth+1).slice(0,8).map(el=>[el.tagName,el.className,el.getBoundingClientRect().right])}));
    assert.ok(widths.document<=widths.window+1,view+": "+JSON.stringify(widths));
    await saveAssistant.click({trial:true});
   }
  }
  await page.setViewportSize({width:1366,height:900});
  await page.getByRole("button",{name:"Ativar tema claro",exact:true}).click();
  await readable(sections.getByRole("button",{name:"Testes e piloto",exact:true}));
  await readable(saveAssistant);
  await page.getByRole("button",{name:"Ativar tema escuro",exact:true}).click();
  await readable(sections.getByRole("button",{name:"Testes e piloto",exact:true}));
  await readable(saveAssistant);
  assert.equal(await saveAssistant.count(),1);
  const learningButton=sections.getByRole("button",{name:"Aprendizado",exact:true});
  await learningButton.click();
  const learning=page.getByRole("region",{name:"Aprendizado revisado",exact:true});
  await learning.waitFor();
  assert.equal(await learning.locator("[data-learning-state]").count(),2);
  const reviewed=learning.locator('[data-learning-state="Revisada"]');
  await reviewed.waitFor();
  assert.match(await reviewed.innerText(),/Vocês fazem PMOC/);
  const category=learning.getByLabel("Categoria do aprendizado",{exact:true});
  await category.selectOption("Região");
  assert.equal(await learning.locator("[data-learning-state]").count(),1);
  assert.match(await learning.locator("[data-learning-state]").innerText(),/Pausada/);
  await category.selectOption("Todas");
  const reviewFilter=learning.getByLabel("Situação do aprendizado",{exact:true});
  await reviewFilter.selectOption("Revisada");
  assert.equal(await learning.locator("[data-learning-state]").count(),1);
  await reviewFilter.selectOption("Todas");
  await learning.getByLabel("Buscar resposta",{exact:true}).fill("pmoc");
  assert.equal(await learning.locator("[data-learning-state]").count(),1);
  const sim=learning.getByLabel("Simular pergunta da base",{exact:true});
  await sim.fill("Vocês fazem PMOC?");
  await learning.getByText(/Correspondência exata: Sim, realizamos PMOC/).waitFor();
  await sections.getByRole("button",{name:"Equipe e horários",exact:true}).click();
  await learningButton.click();
  assert.equal(await sim.inputValue(),"Vocês fazem PMOC?");
  assert.equal(await learning.getByLabel("Buscar resposta",{exact:true}).inputValue(),"pmoc");
  for(const [width,height] of [[1366,900],[1280,720],[390,844]]){
   await page.setViewportSize({width,height});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Aprendizado sem transbordamento");
   await readable(reviewed.locator("[class*='learningCardStatus'] > strong"));
  }
  await page.setViewportSize({width:1366,height:900});
  await page.getByRole("button",{name:"Ativar tema claro",exact:true}).click();
  await readable(reviewed.locator("[class*='learningCardStatus'] > strong"));
  await page.getByRole("button",{name:"Ativar tema escuro",exact:true}).click();
  assert.equal(connectionLearningMutations.length,0);
  console.log("AUDIT_LEARNING_WORKBENCH_PASS");
  console.log("AUDIT_ASSISTANT_WORKBENCH_PASS");
  console.log("AUDIT_IA_READINESS_PASS");
  await page.locator("#proar-header-assistant-dock").getByRole("button",{name:"Abrir ProAR IA",exact:true}).waitFor({state:"visible"});
  await page.locator("#proar-header-guide-dock").getByRole("button",{name:"Como fazer?",exact:true}).waitFor({state:"visible"});
  await page.getByRole("button",{name:"Geral secundário fictício",exact:false}).first().click();
  const additionalSummary=page.locator("[data-channel-inbox-summary]");
  await additionalSummary.waitFor();
  assert.equal(await additionalSummary.locator("article").count(),4);
  assert.ok(await additionalSummary.evaluate(el=>[2,4].includes(getComputedStyle(el).gridTemplateColumns.split(" ").length)));
  console.log("AUDIT_CHANNEL_SUMMARY_PARITY_PASS");
  const extraSla=page.locator("button[data-pending]").filter({hasText:"CLIENTE FICTÍCIO"}).first();
  await extraSla.getByText("SLA não calculado",{exact:true}).waitFor();
  assert.equal(await extraSla.locator('[data-sla="estourado"]').count(),0,"Sem expediente não há atraso de SLA");


  await page.locator("button[data-pending]").filter({hasText:"CLIENTE FICTÍCIO"}).first().click();
  const composer=page.getByRole("textbox",{name:"Mensagem pelo WhatsApp 2",exact:true});
  await composer.waitFor({state:"visible"});
  await composer.fill("Rascunho fictício, não enviar");
  const send=page.getByRole("button",{name:"Enviar",exact:true});
  await send.waitFor({state:"visible"});
  const extraQueue=page.getByRole("complementary",{name:"Caixa de entrada do WhatsApp 2",exact:true});
  const beforeExtra=await extraQueue.boundingBox();assert.ok(beforeExtra.width>=319);
  const extraStrip=extraQueue.locator("[data-channel-inbox-filters]");
  assert.ok(await extraStrip.evaluate(el=>getComputedStyle(el).display==="grid"&&el.scrollWidth<=el.clientWidth+1&&getComputedStyle(el).gridTemplateColumns.split(" ").length===5));
  assert.ok(await extraStrip.locator("button").evaluateAll(els=>els.length===5&&els.every(el=>Math.abs(el.getBoundingClientRect().top-els[0].getBoundingClientRect().top)<3&&el.getBoundingClientRect().right<=el.parentElement.getBoundingClientRect().right+1)));
  assert.ok(await extraQueue.locator("[data-channel-inbox-search]").evaluate(el=>{const svg=el.querySelector("svg"),input=el.querySelector("input"),a=svg.getBoundingClientRect(),b=input.getBoundingClientRect();return getComputedStyle(svg).position==="absolute"&&a.left>=b.left&&a.right<=b.right&&parseFloat(getComputedStyle(input).paddingLeft)>=36}));
  assert.match(await extraQueue.getByRole("button",{name:"Abrir por número",exact:true}).innerText(),/Nova/);
  await page.getByRole("button",{name:"Ficha do cliente",exact:true}).click();
  const drawer=page.getByRole("complementary",{name:"Contexto da conversa",exact:true});
  await drawer.waitFor({state:"visible"});
  await drawer.getByText("CLIENTE FICTÍCIO",{exact:true}).waitFor({state:"visible"});
  assert.equal(await drawer.getByText("CLI-UUID-FICTICIO",{exact:true}).count(),0);
  const afterExtra=await extraQueue.boundingBox();assert.ok(Math.abs(afterExtra.width-beforeExtra.width)<=1,"A ficha não pode comprimir a fila adicional");
  assert.equal(await drawer.evaluate(el=>getComputedStyle(el).position),"relative");
  const hBox=await page.getByRole("log").boundingBox(),dBox=await drawer.boundingBox();assert.ok(hBox.x+hBox.width<=dBox.x+1,"Ficha adicional nunca cobre as bolhas");
  const box=await send.boundingBox(),side=await drawer.boundingBox();
  assert.ok(box.y+box.height<=900&&(box.x+box.width<=side.x+1||box.y>=side.y+side.height-1),"Enviar precisa permanecer visível e livre da ficha");
  await drawer.getByRole("button",{name:"Fechar contexto da conversa",exact:true}).click();
  await page.getByRole("button",{name:"Mais ações",exact:true}).click();
  assert.ok(await drawer.isVisible());
  assert.equal(await composer.inputValue(),"Rascunho fictício, não enviar");
  await drawer.getByText("Tarefa de retorno",{exact:true}).click();
  const returnPanel=drawer.getByRole("region",{name:"Tarefa de retorno deste número",exact:true});
  const dueDate=new Date(Date.now()+86400000).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"});
  await returnPanel.getByLabel("Data do retorno",{exact:true}).fill(dueDate);
  await returnPanel.getByLabel("Horário do retorno",{exact:true}).fill("09:00");
  await returnPanel.getByLabel("Descrição do retorno",{exact:true}).fill("Conferir aceite do técnico fictício");
  await returnPanel.getByRole("button",{name:"Criar tarefa de retorno",exact:true}).click();
  await returnPanel.getByRole("button",{name:"Concluir tarefa",exact:true}).waitFor({state:"visible"});
  assert.equal(taskCommands[0].dueAt,new Date(dueDate.split("/").reverse().join("-")+"T09:00:00-03:00").toISOString());
  await returnPanel.getByRole("button",{name:"Concluir tarefa",exact:true}).click();
  await returnPanel.getByText(/Último retorno concluído em/).waitFor({state:"visible"});
  assert.equal(taskCommands.length,2);assert.equal(taskCommands[1].taskId,taskCommands[0].requestId);
  assert.equal(await composer.inputValue(),"Rascunho fictício, não enviar");
  console.log("AUDIT_EXTRA_FOLLOWUP_PASS");
  await drawer.locator('summary').filter({hasText:"Ações no ERP"}).click();
  await drawer.getByText("Orçamento desta conversa",{exact:true}).click();
  await drawer.getByRole("button",{name:"Consultar orçamento da conversa",exact:true}).click();
  const extraQuoteConfirm=drawer.getByRole("button",{name:"Confirmar criação do rascunho",exact:true});
  await extraQuoteConfirm.waitFor();assert.ok(await extraQuoteConfirm.isDisabled());assert.equal(shortcutWrites.length,0);
  await drawer.getByRole("radio",{name:"Selecionar solicitação para criar rascunho"}).check();await extraQuoteConfirm.click();
  await drawer.getByText("Rascunho confirmado.",{exact:false}).waitFor();assert.equal(shortcutWrites.length,1);assert.equal(shortcutWrites[0].channel,"2");assert.ok((await drawer.getByRole("link",{name:"Abrir orçamento no ERP",exact:true}).getAttribute("href")).includes("registro=ORC-CRM-"));
  await drawer.getByText("Orçamento desta conversa",{exact:true}).click();
  await drawer.locator('summary').filter({hasText:"Ações no ERP"}).click();
  assert.equal(await composer.inputValue(),"Rascunho fictício, não enviar");
  const actionBox=await send.boundingBox(), actionDrawer=await drawer.boundingBox();
  assert.ok((actionBox.x+actionBox.width<=actionDrawer.x+1||actionBox.y>=actionDrawer.y+actionDrawer.height-1),"Mais ações não pode cobrir Enviar");
  await drawer.getByRole("button",{name:"Fechar contexto da conversa",exact:true}).click();
  await composer.fill("");
  console.log("AUDIT_ATTENDANCE_DRAWER_PASS");
  // Apenas comandos sintéticos de fila, nenhum envio.
  await page.getByRole("button",{name:"Marcar como atendido",exact:true}).click();
  await extraQueue.locator("button[data-pending]").filter({hasText:"CLIENTE FICTÍCIO"}).waitFor({state:"hidden"});
  const attended=extraQueue.locator("[data-inbox-attended-filter]");
  await attended.click();
  await extraQueue.locator("button[data-pending]").filter({hasText:"CLIENTE FICTÍCIO"}).click();
  await page.getByRole("button",{name:"Reabrir atendimento",exact:true}).click();
  await page.getByRole("button",{name:"Marcar como atendido",exact:true}).waitFor({state:"visible"});
  assert.equal(attendedRequested,2);assert.equal(await attended.getAttribute("aria-pressed"),"false");
  console.log("AUDIT_ATTENDED_QUEUE_PASS");
  const quick=page.getByRole("group",{name:"Filtros rápidos deste número"});
  await quick.getByRole("button",{name:/^Minhas/}).click();
  assert.equal(await quick.getByRole("button",{name:/^Minhas/}).getAttribute("aria-pressed"),"true");
  await page.getByText("Nenhuma conversa no filtro atual.",{exact:true}).waitFor();
  await quick.getByRole("button",{name:/^Todas/}).click();
  const sort=page.getByRole("combobox",{name:"Ordenar conversas deste número",exact:true});
  assert.ok(await sort.evaluate(el=>el.getBoundingClientRect().right<=el.closest("[data-channel-inbox-settings]").getBoundingClientRect().right+1),"Ordenar não pode transbordar a coluna.");

  await sort.selectOption("recent");assert.equal(await sort.inputValue(),"recent");
  const extraStep=page.getByRole("combobox",{name:"Filtrar próxima ação",exact:true});await extraStep.selectOption("resolution");await page.getByText("Nenhuma conversa no filtro atual.",{exact:true}).waitFor();await extraStep.selectOption("all");
  console.log("AUDIT_EXTRA_OPERATIONAL_STEP_PASS");
  await page.getByRole("button",{name:"Abrir por número",exact:true}).click();
  await page.getByPlaceholder("(17) 99999-9999",{exact:true}).fill("(11) 99999-0001");
  await page.getByRole("button",{name:"Localizar conversa",exact:true}).click();
  await composer.waitFor({state:"visible"});
  const log=page.getByRole("log");
  const oldDay=new Date(Date.now()-86400000).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"});
  const todayDay=new Date().toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"});
  await log.getByText(oldDay,{exact:true}).waitFor();
  await log.getByText(todayDay,{exact:true}).waitFor();
  const department=page.getByRole("combobox",{name:"Filtrar setor deste número",exact:true});
  await department.selectOption("Financeiro");
  await page.getByText("Nenhuma conversa no filtro atual.",{exact:true}).waitFor();
  await department.selectOption("Geral");
  await page.locator("button[data-pending]").filter({hasText:"CLIENTE FICTÍCIO"}).first().waitFor();
  assert.equal(await department.getByRole("option",{name:"Comercial",exact:true}).count(),0);
  console.log("AUDIT_ATTENDANCE_SECTOR_PASS");
  console.log("AUDIT_ATTENDANCE_PARITY_PASS");
  await page.getByRole("button",{name:"Grupos",exact:true}).click();
  const groupPanel=page.getByRole("region",{name:"Grupos de WhatsApp",exact:true});
  await groupPanel.getByText("A consulta dos grupos demorou mais que o esperado.",{exact:true}).waitFor({timeout:17000});
  await groupPanel.getByRole("button",{name:"Tentar novamente",exact:true}).click();
  await groupPanel.getByRole("button",{name:"GRUPO FICTÍCIO",exact:true}).waitFor();
  console.log("AUDIT_GROUP_RETRY_PASS");
  const groupList=groupPanel.getByRole("complementary",{name:"Lista de grupos",exact:true});
  const groupRow=groupList.getByRole("button",{name:"GRUPO FICTÍCIO",exact:true});
  assert.match(await groupRow.innerText(),/Abra para consultar o histórico/);
  const groupQuery=groupList.getByRole("searchbox",{name:"Buscar grupo",exact:true});
  await groupQuery.fill("grupo ficticio");await groupRow.waitFor();
  await groupQuery.fill("não há grupo");await groupList.getByText("Nenhum grupo encontrado.",{exact:true}).waitFor();await groupQuery.fill("");
  for(const [width,height] of [[1366,900],[1280,720],[390,844]]){
   await page.setViewportSize({width,height});
   if(width===390&&await groupPanel.getByRole("button",{name:"Voltar aos grupos",exact:true}).isVisible())await groupPanel.getByRole("button",{name:"Voltar aos grupos",exact:true}).click();
   assert.ok(await groupQuery.evaluate(el=>{const a=el.getBoundingClientRect(),b=el.parentElement.querySelector("svg").getBoundingClientRect();return b.left>=a.left&&b.right<=a.right&&parseFloat(getComputedStyle(el).paddingLeft)>=34;}),"Lupa dentro da busca de grupo");
   await groupRow.click();
   await groupPanel.getByRole("log").getByText("Mensagem de grupo fictícia",{exact:true}).waitFor();
   assert.match(await groupPanel.getByRole("log").innerText(),/30\/12\/2026.*12:35/);
   if(width===390)await groupPanel.getByRole("button",{name:"Voltar aos grupos",exact:true}).click();
   assert.match(await groupRow.innerText(),/Mensagem de grupo fictícia/);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  await page.setViewportSize({width:1366,height:900});
  await page.getByRole("button",{name:"Ativar tema claro",exact:true}).click();
  await page.locator('main[data-proar-appearance="light"]').waitFor();
  console.log("GROUP_THEME_COMPUTED",JSON.stringify(await groupRow.locator("strong").evaluate(el=>{const a=getComputedStyle(el),b=getComputedStyle(el.closest("button"));return {text:a.color,textBg:a.backgroundColor,button:b.backgroundColor,buttonColor:b.color,theme:el.closest("main")?.dataset.proarAppearance};})));
  await readable(groupRow.locator("strong"));
  await readable(groupRow);
  await readable(groupRow.locator("time"));
  await page.getByRole("button",{name:"Ativar tema escuro",exact:true}).click();
  const groupAccountPicker=page.getByRole("combobox",{name:"Número de WhatsApp",exact:true});
  await groupAccountPicker.selectOption("2");
  const salesGroup=groupList.getByRole("button",{name:"GRUPO COMERCIAL FICTÍCIO",exact:true});await salesGroup.waitFor();
  assert.match(await salesGroup.innerText(),/Abra para consultar o histórico/);
  assert.doesNotMatch(await salesGroup.innerText(),/Mensagem de grupo fictícia/);
  console.log("AUDIT_GROUP_INBOX_VIEWPORT_PASS");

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
  assert.equal(await mail.getByRole("button",{name:"Atualizar e-mails e contas",exact:true}).count(),1);
  for(const [width,height] of [[1280,720],[390,844]]){
   await page.setViewportSize({width,height});
   const email=mail.getByLabel("E-mail",{exact:true});
   const eb=await email.boundingBox(),pb=await pwd.boundingBox();
   assert.ok(Math.abs(eb.x-pb.x)<2&&eb.width>=pb.width,"Formulário alinhado");
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  await page.setViewportSize({width:1366,height:900});
  mailConnected=true;await page.goto(base+"/atendimento");
  await page.getByRole("button",{name:"E-mail",exact:true}).click();
  await mail.getByRole("button",{name:mailAccount.address,exact:true}).waitFor();
  const sender=mail.getByRole("button",{name:/Remetente fictício 1\s+Assunto fictício 1(?:\D|$)/}).first();
  await sender.waitFor({state:"visible"});
  const folders=mail.getByRole("navigation",{name:"Pastas do e-mail",exact:true});
  await folders.getByRole("button",{name:"Rascunhos",exact:true}).waitFor();
  for(const [width,height] of [[1366,900],[1280,720],[390,844]]){
   await page.setViewportSize({width,height});
   if(width===390&&await mail.getByRole("button",{name:"Voltar à pasta",exact:true}).isVisible())await mail.getByRole("button",{name:"Voltar à pasta",exact:true}).click();
   await sender.waitFor({state:"visible"});
   assert.ok(await folders.evaluate(el=>el.scrollWidth<=el.clientWidth+1),"Pastas não podem transbordar");
   await sender.click();
   await mail.getByRole("heading",{name:"Assunto fictício 1",exact:true}).waitFor();
   assert.match(await mail.innerText(),/Corpo de e-mail fictício/);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   if(width===390)await mail.getByRole("button",{name:"Voltar à pasta",exact:true}).click();
  }
  await page.setViewportSize({width:1366,height:900});
  await page.getByRole("button",{name:"Ativar tema claro",exact:true}).click();
  await readable(folders.getByRole("button",{name:"Novo e-mail",exact:true}));
  await page.getByRole("button",{name:"Ativar tema escuro",exact:true}).click();
  await folders.getByRole("button",{name:"Novo e-mail",exact:true}).click();
  const mailDraft=mail.getByRole("form",{name:"Novo e-mail",exact:true});
  await mailDraft.getByLabel("Assunto",{exact:true}).fill("Rascunho fictício");
  await mailDraft.getByLabel("Mensagem",{exact:true}).fill("Texto preservado, não enviar.");
  await page.setViewportSize({width:390,height:844});
  assert.equal(await mailDraft.getByLabel("Mensagem",{exact:true}).inputValue(),"Texto preservado, não enviar.");
  await page.setViewportSize({width:1366,height:900});
  assert.equal(await mailDraft.getByLabel("Assunto",{exact:true}).inputValue(),"Rascunho fictício");
  page.once("dialog",dialog=>dialog.accept());
  await mailDraft.getByRole("button",{name:"Fechar",exact:true}).click();
  assert.equal(readOnlyMutations.length,0,"Nenhuma mensagem real ou ação de pasta deve ser gravada");
  console.log("AUDIT_WEBMAIL_CONNECTED_VIEWPORT_PASS");
  await (await import("./test-audit-compact-channels.mjs")).auditCompactChannels(page);
  mailConnected=false;await page.goto(base+"/atendimento");

  await page.getByRole("button",{name:"Funil (CRM)",exact:true}).click();
  const allCrm=page.getByRole("region",{name:"Funil CRM de todos os canais"});
  await allCrm.getByText("CLIENTE DO GERAL FICTÍCIO",{exact:true}).waitFor();
  assert.equal(await allCrm.getByRole("combobox",{name:"Canal do funil"}).inputValue(),"all");
  assert.equal(await allCrm.getByText("CLIENTE CRM CONSOLIDADO",{exact:true}).count(),1);
  assert.match(await allCrm.getByLabel("Indicadores de todos os canais").innerText(),/150,00/);
  const allSelect=allCrm.getByRole("combobox",{name:"Canal do funil"});
  await allSelect.selectOption("principal:5511912345678");assert.equal(await allCrm.getByText("CLIENTE DO GERAL FICTÍCIO",{exact:true}).count(),0);
  await allSelect.selectOption("2:5511912345670");await allCrm.getByText("CLIENTE DO GERAL FICTÍCIO",{exact:true}).waitFor();
  await allSelect.selectOption("all");await allCrm.getByRole("button",{name:"Consultar mais registros por número"}).click();
  await allCrm.getByText("CLIENTE DO GERAL FICTÍCIO",{exact:true}).waitFor();
  for(const width of [1366,390,320]){await page.setViewportSize({width,height:900});assert.ok(await allCrm.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1));}
  await page.setViewportSize({width:1366,height:900});
  const consolidatedCard=allCrm.locator("article").filter({hasText:"CLIENTE CRM CONSOLIDADO"});
  await consolidatedCard.getByRole("button",{name:/Abrir.*5670/}).click();
  await page.getByRole("region",{name:"WhatsApp 2",exact:true}).waitFor();
  await page.getByText("Dia anterior fictício",{exact:true}).first().waitFor();
  await page.getByRole("button",{name:"Funil (CRM)",exact:true}).click();
  await page.getByRole("region",{name:"Funil CRM de todos os canais"}).getByText("CLIENTE DO GERAL FICTÍCIO",{exact:true}).waitFor();
  console.log("AUDIT_CRM_ALL_NUMBERS_PASS");
  const reviewPanel=allCrm.getByText(/Revisão de propostas após 48h/).first();
  await reviewPanel.waitFor();await reviewPanel.click();
  await allCrm.getByRole("button",{name:"Ver propostas para revisão",exact:true}).click();
  await allCrm.getByText("PROPOSTA PARA REVISÃO",{exact:true}).waitFor();
  assert.equal(await allCrm.getByText("CLIENTE CRM CONSOLIDADO",{exact:true}).count(),0);
  assert.equal(await allCrm.getByText("Revisar retorno após 48h · confira o aceite pelo link",{exact:true}).count(),1);
  await allCrm.getByRole("button",{name:"Ver todas as oportunidades",exact:true}).click();
  console.log("AUDIT_CRM_STAFF_QUOTE_48H_PASS");
  await page.getByRole("button",{name:"Canal principal",exact:true}).click();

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
  crmVisualFixture=true;
  await page.getByRole("button",{name:"Atualizar funil",exact:true}).click();
  const crmBoard=page.getByLabel("Oportunidades por etapa",{exact:true});
  await crmBoard.waitFor();
  for(const [width,height] of [[1366,900],[1280,720],[430,932],[390,844],[320,720]]){
    await page.setViewportSize({width,height});
    assert.equal(await crmBoard.locator(":scope > section").count(),3);
    assert.equal(await crmBoard.locator("article").count(),3);
    assert.ok(await crmBoard.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1));
    assert.equal(await crmBoard.evaluate(el=>Array.from(el.children).every(c=>c.getBoundingClientRect().y===el.children[0].getBoundingClientRect().y)),width>760);
    const switcher=page.getByRole("navigation",{name:"Visualização do funil",exact:true});
    await switcher.getByRole("button",{name:"Quadro",exact:true}).click();
    assert.ok(await crmBoard.evaluate(el=>Array.from(el.children).every(c=>c.getBoundingClientRect().y===el.children[0].getBoundingClientRect().y)));
    await switcher.getByRole("button",{name:"Lista",exact:true}).click();
    assert.ok(await crmBoard.evaluate(el=>el.children[1].getBoundingClientRect().y>el.children[0].getBoundingClientRect().y));
    const card=crmBoard.locator("article").first();
    const details=card.getByText("Detalhes e ações",{exact:true});
    await details.click();assert.equal(await card.locator("details").first().getAttribute("open"),"");
    await details.click();
    await switcher.getByRole("button",{name:"Automático",exact:true}).click();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  await page.setViewportSize({width:1366,height:900});
  console.log("AUDIT_CRM_VISUAL_ONLY_PASS");
  crmMarketingFixture=true;await page.getByRole("button",{name:"Atualizar funil",exact:true}).click();
  await page.getByRole("button",{name:"Indicadores",exact:true}).click();
  await page.getByRole("button",{name:"Gerar relatório consolidado",exact:true}).click();
  const acquisition=page.getByRole("region",{name:"Origem comercial registrada"});
  await acquisition.getByText("Instagram",{exact:true}).waitFor();
  const acquisitionCard=acquisition.locator("article").filter({hasText:"Instagram"});
  for(const width of [1366,390,320]){
   await page.setViewportSize({width,height:900});
   assert.match(await acquisitionCard.innerText(),/2 orçamentos · 2 com vínculo/);
   assert.match(await acquisitionCard.innerText(),/150,00.*parcial/);
   assert.match(await acquisition.innerText(),/CAC não disponível/);
   const receipts=page.getByRole("region",{name:"Recebimentos por origem comercial"});
   assert.match(await receipts.innerText(),/250,00/);assert.match(await receipts.innerText(),/Custo gerencial:.*100,00/);assert.match(await receipts.innerText(),/Base parcial/);
   assert.ok(await acquisition.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1));
  }
  await page.setViewportSize({width:1366,height:900});
  console.log("AUDIT_CRM_ACQUISITION_REPORT_PASS");

  await page.getByRole("button",{name:"Por número",exact:true}).click();
  const channelCrm=page.getByRole("region",{name:"CRM por número de WhatsApp",exact:true});
  await channelCrm.getByRole("combobox",{name:"Número do CRM",exact:true}).selectOption("2:5511912345670");
  await channelCrm.getByText("CLIENTE CRM SECUNDÁRIO",{exact:true}).waitFor();
  assert.match(await channelCrm.getByLabel("Indicadores da página do número").innerText(),/ORIGEM A CONFERIR\s+1/);
  for(const [width,height] of [[1366,900],[390,844],[320,720]]){
   await page.setViewportSize({width,height});
   assert.ok(await channelCrm.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  await channelCrm.getByRole("textbox",{name:"Buscar no CRM do número"}).fill("sem correspondência");
  await channelCrm.getByText("Nenhum registro confirmado nesta página.",{exact:true}).waitFor();
  await channelCrm.getByRole("textbox",{name:"Buscar no CRM do número"}).fill("");
  const sourceSelect=channelCrm.getByRole("combobox",{name:"Origem do contato",exact:true});
  const sourceReview=channelCrm.getByRole("region",{name:"Conferir ação do CRM por número",exact:true});
  assert.equal(await sourceSelect.inputValue(),"Não informada");
  await sourceSelect.selectOption("Instagram");await sourceReview.getByText(/Nova origem:/).waitFor();
  await sourceReview.getByRole("button",{name:"Cancelar",exact:true}).click();assert.equal(extraSourceWrites.length,0);
  await sourceSelect.selectOption("Instagram");await sourceReview.getByRole("button",{name:"Confirmar no ProAR",exact:true}).click();
  await channelCrm.getByText(/Origem do contato registrada/).waitFor();
  await sourceSelect.locator("option:checked").filter({hasText:"Instagram"}).waitFor({state:"attached"});assert.equal(await sourceSelect.inputValue(),"Instagram");
  assert.equal(extraSourceWrites.length,1);assert.equal(extraCrmWrites.length,0);
  console.log("AUDIT_CRM_ADDITIONAL_SOURCE_PASS");
  await channelCrm.getByRole("button",{name:"Criar rascunho",exact:true}).click();
  const extraReview=channelCrm.getByRole("region",{name:"Conferir ação do CRM por número",exact:true});
  await extraReview.getByRole("button",{name:"Cancelar",exact:true}).click();
  assert.equal(extraCrmWrites.length,0);
  await channelCrm.getByRole("button",{name:"Criar rascunho",exact:true}).click();
  await extraReview.getByRole("button",{name:"Confirmar no ProAR",exact:true}).click();
  await channelCrm.getByText(/Rascunho fictício salvo sem preço/).waitFor();
  await channelCrm.getByRole("button",{name:"Gerar OS aberta",exact:true}).click();
  await extraReview.getByText(/Orçamento ORC-FICTICIO/).waitFor();
  await extraReview.getByRole("button",{name:"Confirmar no ProAR",exact:true}).click();
  await channelCrm.getByText(/OS fictícia aberta sem agendamento/).waitFor();
  assert.equal(extraCrmWrites.length,2);
  await channelCrm.getByRole("button",{name:"Gerar OS aberta",exact:true}).waitFor({state:"hidden"});
  await channelCrm.getByText("OS OS-FICTICIA",{exact:true}).waitFor();
  console.log("AUDIT_CRM_ADDITIONAL_WRITE_PASS");
  await page.setViewportSize({width:1366,height:900});
  await channelCrm.getByRole("button",{name:"Abrir conversa",exact:true}).click();
  await page.getByRole("region",{name:"WhatsApp 2",exact:true}).waitFor();
  await page.getByText("Dia anterior fictício",{exact:true}).first().waitFor();
  console.log("AUDIT_CRM_ADDITIONAL_CHANNEL_PASS");
  await page.locator('summary[aria-label="Administração"]').click();
  await page.getByRole("navigation",{name:"Ferramentas administrativas",exact:true}).getByRole("button",{name:"Contas de WhatsApp",exact:true}).click();
  const unified=page.getByRole("region",{name:"Fila unificada de WhatsApps",exact:true});
  await unified.getByText(/52 conversas consultadas/).waitFor();
  await unified.getByRole("combobox",{name:"Filtrar próxima ação em todos os WhatsApps",exact:true}).selectOption("quote");
  await unified.getByText("CLIENTE ORÇAMENTO NA SEGUNDA PÁGINA",{exact:true}).waitFor();
  assert.equal(await unified.locator('[data-channel="2"][data-waiting]').count(),1);
  await unified.getByRole("button",{name:"Carregar mais conversas por número",exact:true}).click();
  await unified.getByText(/53 conversas consultadas/).waitFor();
  await unified.getByRole("combobox",{name:"Filtrar próxima ação em todos os WhatsApps",exact:true}).selectOption("scheduled");
  await unified.getByText("CLIENTE OS NA TERCEIRA PÁGINA",{exact:true}).waitFor();
  for(const [width,height] of [[1366,900],[390,844],[320,720]]){
    await page.setViewportSize({width,height});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  await page.setViewportSize({width:1366,height:900});
  await unified.getByRole("combobox",{name:"Filtrar próxima ação em todos os WhatsApps",exact:true}).selectOption("quote");
  await unified.getByRole("button",{name:/CLIENTE ORÇAMENTO NA SEGUNDA PÁGINA/}).click();
  await page.getByRole("region",{name:"WhatsApp 2",exact:true}).waitFor();
  await page.getByText("Dia anterior fictício",{exact:true}).first().waitFor();
  console.log("AUDIT_UNIFIED_QUEUE_DEEP_SCAN_PASS");
  principalFixture=true;largeQueue=true;await page.goto(base+"/atendimento");
  const primaryEmpty=page.getByRole("region",{name:"Conversa",exact:true});
  const primaryQueueEmpty=page.getByRole("complementary",{name:"Caixa de entrada",exact:true});
  for(const [width,height] of [[1363,936],[1280,720],[390,844]]){
   await page.setViewportSize({width,height});
   await fillsRight(width===390?primaryQueueEmpty:primaryEmpty,width,"Principal vazia");
  }
  await page.setViewportSize({width:1366,height:900});
  const primaryStep=primaryQueueEmpty.getByRole("combobox",{name:"Filtrar próxima ação",exact:true});await primaryStep.selectOption("resolution");await primaryQueueEmpty.getByText("Nenhum resultado",{exact:true}).waitFor();await primaryStep.selectOption("all");
  console.log("AUDIT_PRIMARY_OPERATIONAL_STEP_PASS");
  const primarySla=primaryQueueEmpty.getByRole("button",{name:/CLIENTE PRINCIPAL FICTÍCIO/}).first();
  await primarySla.getByText("SLA não calculado",{exact:true}).waitFor();
  assert.equal(await primarySla.locator('[data-sla="estourado"]').count(),0);
  assert.match(await primarySla.innerText(),/Espera corrida:/);
  console.log("AUDIT_SLA_BUSINESS_CALENDAR_PASS");
  await primaryQueueEmpty.getByRole("button",{name:/CLIENTE PRINCIPAL FICTÍCIO/}).first().click();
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
  for(const width of [1280,1366]){
    await page.setViewportSize({width,height:900});
    const primaryQueue=page.getByRole("complementary",{name:"Caixa de entrada",exact:true});
    const before=await primaryQueue.boundingBox();assert.ok(before.width>=319);
    const strip=primaryQueue.locator("[data-channel-inbox-filters]");
    assert.ok(await strip.locator("button").evaluateAll(els=>els.length===5&&els.every(el=>Math.abs(el.getBoundingClientRect().top-els[0].getBoundingClientRect().top)<3)));
    await page.locator("button[aria-controls=proar-chat-context]").click();
    const contextDrawer=page.getByRole("complementary",{name:"Contexto do atendimento",exact:true});
    const after=await primaryQueue.boundingBox();assert.ok(Math.abs(before.width-after.width)<=1,"A ficha não pode comprimir a fila principal");
    if(width===1280){
     await contextDrawer.getByText("Orçamento desta conversa",{exact:true}).click();
     await contextDrawer.getByRole("button",{name:"Consultar orçamento da conversa",exact:true}).click();
     const confirm=contextDrawer.getByRole("button",{name:"Confirmar criação do rascunho",exact:true});await confirm.waitFor();assert.ok(await confirm.isDisabled());assert.equal(shortcutWrites.length,1);
     await contextDrawer.getByRole("radio",{name:"Selecionar solicitação para criar rascunho"}).check();await confirm.click();
     await contextDrawer.getByText("Rascunho confirmado.",{exact:false}).waitFor();assert.equal(shortcutWrites.length,2);assert.equal(shortcutWrites[1].channel,"principal");
     await contextDrawer.getByRole("button",{name:"Consultar orçamento da conversa",exact:true}).click();
     await contextDrawer.getByRole("link",{name:/Abrir ORC-CRM-/}).waitFor();assert.equal(await confirm.count(),0);
     await contextDrawer.getByText("Orçamento desta conversa",{exact:true}).click();
     console.log("AUDIT_CONVERSATION_QUOTE_SHORTCUT_PASS");
    }
    assert.equal(await contextDrawer.evaluate(el=>getComputedStyle(el).position),"relative");
    const chatBox=await page.getByRole("region",{name:"Conversa",exact:true}).boundingBox(),drawerBox=await contextDrawer.boundingBox();assert.ok(chatBox.x+chatBox.width<=drawerBox.x+1,"Ficha principal nunca cobre a conversa");
    assert.ok((await page.getByRole("region",{name:"Conversa",exact:true}).boundingBox()).width>=300,"A conversa deve continuar legível");
    await page.locator("button[aria-controls=proar-chat-context]").click();
  }
  console.log("AUDIT_INBOX_QUEUE_STABLE_PASS");
  for(const [width,height] of [[1363,936],[1280,720],[390,844]]){
    await page.setViewportSize({width,height});
    if(width===390&&await page.getByRole("button",{name:"Voltar à lista",exact:true}).isVisible())await page.getByRole("button",{name:"Voltar à lista",exact:true}).click();
    const q=page.getByRole("complementary",{name:"Caixa de entrada",exact:true});
    const filters=q.locator("[data-channel-inbox-filters]");
    await filters.waitFor();
    assert.ok(await filters.evaluate(el=>el.clientHeight>=44&&el.scrollWidth<=el.clientWidth+1),"Faixa de filtros não pode colapsar com 50 conversas");
    assert.equal(await q.locator("[data-unread][data-tone]").count(),50);
    const search=q.getByLabel("Buscar atendimento",{exact:true});
    const beforeSearch=await search.boundingBox();
    const rows=q.locator("[data-unread][data-tone]");
    await rows.last().scrollIntoViewIfNeeded();
    const afterSearch=await search.boundingBox();
    assert.ok(Math.abs(beforeSearch.y-afterSearch.y)<2,"Busca precisa ficar fixa ao rolar fila");
    await rows.first().getByRole("button").first().click();
    const send=page.getByRole("button",{name:"Enviar resposta",exact:true});
    await send.waitFor();
    await fillsRight(page.getByRole("region",{name:"Conversa",exact:true}),width,"Principal selecionada");
    const sendBox=await send.boundingBox();
    assert.ok(sendBox.y>=0&&sendBox.y+sendBox.height<=height+1,"Enviar visível sem rolagem externa");
    assert.ok(await page.evaluate(()=>window.scrollY<=1),"Seleção não deve rolar a página");
    if(width>700){
      const before=await page.getByRole("region",{name:"Conversa",exact:true}).boundingBox();
      await page.locator("button[aria-controls=proar-chat-context]").click();
      const contextDrawer=page.getByRole("complementary",{name:"Contexto do atendimento",exact:true});
      const after=await page.getByRole("region",{name:"Conversa",exact:true}).boundingBox();
      assert.ok(after.width<before.width&&after.width>=300,"A ficha reserva espaço sem tornar a conversa ilegível");
      const d=await contextDrawer.boundingBox(),b=await send.boundingBox();
      assert.ok(b.y>=d.y+d.height-1||b.x+b.width<=d.x+1,"Ficha não sobrepõe Enviar");
      await page.locator("button[aria-controls=proar-chat-context]").click();
    }
  }
  await page.setViewportSize({width:1366,height:900});
  await page.getByRole("button",{name:"Ativar modo foco",exact:true}).click();
  assert.equal(await page.getByRole("complementary",{name:"Menu lateral"}).isVisible(),false);
  await fillsRight(page.getByRole("region",{name:"Conversa",exact:true}),1366,"Principal modo foco");
  await page.keyboard.press("Escape");
  assert.ok(await page.getByRole("complementary",{name:"Menu lateral"}).isVisible());
  console.log("AUDIT_50_CONVERSAS_VIEWPORT_PASS");
  await page.getByRole("button",{name:"Geral secundário fictício",exact:false}).first().click();
  const longExtra=page.getByRole("complementary",{name:"Caixa de entrada do WhatsApp 2",exact:true});
  await longExtra.locator("button[data-pending]").filter({hasText:"CLIENTE FICTÍCIO"}).first().waitFor();
  const extraSection=page.getByRole("region",{name:"WhatsApp 2",exact:true});
  for(const [width,height] of [[1363,936],[1280,720],[390,844]]){
    await page.setViewportSize({width,height});
    await fillsRight(extraSection,width,"Secundária vazia/selecionada");
  }
  await page.setViewportSize({width:1366,height:900});
  for(const [width,height] of [[1363,936],[1280,720],[390,844]]){
    await page.setViewportSize({width,height});
    if(width===390&&await page.getByRole("button",{name:"Voltar à lista",exact:true}).isVisible())await page.getByRole("button",{name:"Voltar à lista",exact:true}).click();
    const strip=longExtra.locator("[data-channel-inbox-filters]");
    assert.ok(await strip.evaluate(el=>el.clientHeight>=44&&el.scrollWidth<=el.clientWidth+1));
    assert.equal(await longExtra.locator("button[data-pending]").count(),50);
    await longExtra.locator("button[data-pending]").first().click();
    await composer.waitFor();
    await send.waitFor();
    const b=await send.boundingBox();
    await fillsRight(extraSection,width,"Secundária selecionada");
    await fillsRight(extraSection.locator("[data-extra-thread-open] > main"),width,"Conversa secundária selecionada",22);
    assert.ok(b.y>=0&&b.y+b.height<=height+1,"Enviar secundário deve caber sem rolar a página");
    if(width===390)await page.getByRole("button",{name:"Voltar à lista",exact:true}).click();
  }
  await page.setViewportSize({width:1366,height:900});
  console.log("AUDIT_50_COMERCIAL_VIEWPORT_PASS");

  // A escolha de Caixa principal é por número; reproduz o Geral físico 2
  // sem mudar a conexão real e garante o mesmo limite absoluto de largura.
  preferredExtraFixture=true;await page.goto(base+"/atendimento");
  const preferredBox=page.getByRole("region",{name:"WhatsApp 2",exact:true});
  const preferredQueue=preferredBox.getByRole("complementary",{name:"Caixa de entrada do WhatsApp 2",exact:true});
  await preferredQueue.locator("button[data-pending]").filter({hasText:"CLIENTE FICTÍCIO"}).first().waitFor();
  for(const [width,height] of [[1363,936],[1280,720],[390,844]]){
   await page.setViewportSize({width,height});
   const empty=await fillsRight(preferredBox,width,"Geral físico 2 vazio");
   if(width>760){
    const emptyChat=preferredBox.locator("[data-extra-thread-open] > main");
    await fillsRight(emptyChat,width,"Geral físico 2 conversa vazia",22);
    await page.getByRole("button",{name:"Ativar modo foco",exact:true}).click();
    const focus=await fillsRight(preferredBox,width,"Geral físico 2 vazio modo foco");
    assert.ok(focus.x<=20&&focus.width>empty.width+100,"Modo foco deve ganhar largura do menu");
    await page.keyboard.press("Escape");
   }
  }
  await page.setViewportSize({width:1363,height:936});
  await preferredQueue.locator("button[data-pending]").first().click();
  const preferredComposer=preferredBox.getByRole("textbox",{name:"Mensagem pelo WhatsApp 2",exact:true});
  await preferredComposer.waitFor();
  for(const [width,height] of [[1363,936],[1280,720],[390,844]]){
   await page.setViewportSize({width,height});
   const box=await fillsRight(preferredBox,width,"Geral físico 2 selecionado");
   const chat=preferredBox.locator("[data-extra-thread-open] > main");
   const before=await fillsRight(chat,width,"Geral físico 2 conversa selecionada",22);
   if(width>760){
    await preferredBox.getByRole("button",{name:"Ficha do cliente",exact:true}).click();
    const after=await chat.boundingBox(),drawer=await preferredBox.getByRole("complementary",{name:"Contexto da conversa",exact:true}).boundingBox();
    assert.ok(after.width<before.width&&after.width>=300&&after.x+after.width<=drawer.x+1,"Ficha física ocupa track separado do chat");
    await preferredBox.getByRole("button",{name:"Fechar contexto da conversa",exact:true}).click();
    await page.getByRole("button",{name:"Ativar modo foco",exact:true}).click();
    const focus=await fillsRight(preferredBox,width,"Geral físico 2 selecionado modo foco");
    assert.ok(focus.x<=20&&focus.width>box.width+100,"Modo foco deve ganhar largura com conversa aberta");
    await fillsRight(chat,width,"Geral físico 2 conversa modo foco",22);
    await page.keyboard.press("Escape");
   }
   const send=preferredBox.getByRole("button",{name:"Enviar",exact:true});
   const b=await send.boundingBox();
   assert.ok(b&&b.y>=0&&b.y+b.height<=height+1);
  }
  await page.setViewportSize({width:1366,height:900});
  preferredExtraFixture=false;await page.goto(base+"/atendimento");
  await page.getByRole("complementary",{name:"Caixa de entrada",exact:true}).waitFor();
  console.log("AUDIT_INBOX_FULL_WIDTH_PASS");

  // Both approved compact screens: no persistent sidebar on mobile, sticky search,
  // and completion/reopening without selecting or reading a customer thread.
  for(const [width,height] of [[320,640],[390,844],[430,932]]){
    await page.setViewportSize({width,height});
    const primary=page.getByRole("complementary",{name:"Caixa de entrada",exact:true});
    await primary.waitFor();
    assert.equal(await page.getByRole("complementary",{name:"Menu lateral"}).isVisible(),false);
    const list=primary.locator("[class*=queueList]");const l=await list.boundingBox();
    assert.ok(l.height>=height*.60,`Fila principal deve ocupar 60% do celular: ${width}×${height}, ${l.height}`);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    const advanced=primary.getByRole("button",{name:"Filtros avançados",exact:true});await advanced.click();
    await primary.getByRole("combobox",{name:"Ordenar conversas",exact:true}).waitFor({state:"visible"});
    await primary.getByRole("combobox",{name:"Filtrar próxima ação",exact:true}).waitFor({state:"visible"});
    await primary.getByRole("button",{name:/^Minhas/}).waitFor({state:"visible"});await primary.getByRole("button",{name:/^Fixadas/}).waitFor({state:"visible"});
    await advanced.click();
    await primary.locator("[data-unread][data-tone] > button").first().click();
    const history=page.getByLabel("Histórico da conversa",{exact:true});await history.waitFor();
    const h=await history.boundingBox(),sendBox=await page.getByRole("button",{name:"Enviar resposta",exact:true}).boundingBox();
    assert.ok(h.height>=height*.50,`Histórico principal deve ocupar metade do celular: ${h.height}`);assert.ok(sendBox&&sendBox.y+sendBox.height<=height+1);
    await page.getByRole("button",{name:"Voltar à lista",exact:true}).click();
  }
  await page.goto(base+"/atendimento");
  await page.setViewportSize({width:390,height:844});
  const qdirect=page.getByRole("complementary",{name:"Caixa de entrada",exact:true});
  const primaryMenu=qdirect.getByRole("button",{name:"Ações de atendimento: CLIENTE PRINCIPAL FICTÍCIO",exact:true});await primaryMenu.waitFor();
  const primaryComplete=qdirect.getByRole("button",{name:"Marcar como atendido: CLIENTE PRINCIPAL FICTÍCIO",exact:true});
  const priorDirect=directCommands.length;
  await primaryMenu.click();assert.equal(directCommands.length,priorDirect);await primaryComplete.click();
  await qdirect.getByRole("button",{name:"Desfazer",exact:true}).click();assert.equal(directCommands.length,priorDirect);
  failDirect=true;await primaryMenu.click();await primaryComplete.click();await page.getByText("Chegou uma nova mensagem. Confira antes de concluir.",{exact:true}).waitFor();assert.ok(await primaryMenu.isVisible());assert.equal(await page.locator("#chat-message").isVisible(),false);
  failDirect=false;await primaryMenu.click();await primaryComplete.click();await primaryMenu.waitFor({state:"hidden"});assert.ok(primaryAttended);assert.equal(await page.locator("#chat-message").isVisible(),false);
  await qdirect.locator("[data-inbox-attended-filter]").click();await primaryMenu.click();const reopenDirect=qdirect.getByRole("button",{name:"Reabrir atendimento: CLIENTE PRINCIPAL FICTÍCIO",exact:true});await reopenDirect.click();await primaryMenu.waitFor({state:"hidden"});assert.equal(await page.locator("#chat-message").isVisible(),false);assert.equal(primaryAttended,false);
  await page.getByRole("button",{name:"Abrir menu da central",exact:true}).click();await page.getByRole("button",{name:"Geral secundário fictício",exact:false}).first().click();
  const physical=page.getByRole("region",{name:"WhatsApp 2",exact:true}),physicalQueue=physical.getByRole("complementary",{name:"Caixa de entrada do WhatsApp 2",exact:true});
  await physicalQueue.locator("button[data-pending]").first().waitFor();
  for(const [width,height] of [[320,640],[390,844],[430,932]]){
    await page.setViewportSize({width,height});const l=await physicalQueue.locator("[class*=queueList]").boundingBox();assert.ok(l.height>=height*.60,`Fila adicional deve ocupar 60%: ${l.height}`);
    await physicalQueue.locator("button[data-pending]").first().click();await physical.getByRole("log").waitFor();const h=await physical.getByRole("log").boundingBox();assert.ok(h.height>=height*.50,`Histórico adicional deve ocupar metade do celular: ${h.height}`);
    const sendBox=await physical.getByRole("button",{name:"Enviar",exact:true}).boundingBox();assert.ok(sendBox&&sendBox.y+sendBox.height<=height+1);await physical.getByRole("button",{name:"Mais ações",exact:true}).click();await physical.getByRole("button",{name:"Assumir atendimento",exact:false}).waitFor({state:"visible"});await physical.getByRole("button",{name:"Fechar contexto da conversa",exact:true}).click();await physical.getByRole("button",{name:"Voltar à lista",exact:true}).click();
  }
  const extraMenu=physicalQueue.getByRole("button",{name:"Ações de atendimento: CLIENTE FICTÍCIO",exact:true});await extraMenu.waitFor();await extraMenu.click();const extraComplete=physicalQueue.getByRole("button",{name:"Marcar como atendido: CLIENTE FICTÍCIO",exact:true});await extraComplete.click();await extraMenu.waitFor({state:"hidden"});assert.ok(fixtureAttended);assert.equal(await physical.getByRole("textbox",{name:"Mensagem pelo WhatsApp 2",exact:true}).isVisible(),false);
  assert.ok(directCommands.some(c=>c.channel==="principal"&&c.action==="markAttended")&&directCommands.some(c=>c.channel==="2"&&c.action==="markAttended"));
  // Nova entrada altera o marcador de atendimento e retorna automaticamente à fila.
  extraNewInbound=true;preferredExtraFixture=true;await page.goto(base+"/atendimento");await page.getByRole("region",{name:"WhatsApp 2",exact:true}).getByRole("button",{name:"Ações de atendimento: CLIENTE FICTÍCIO",exact:true}).waitFor();
  assert.equal(await page.getByRole("region",{name:"WhatsApp 2",exact:true}).getByRole("textbox",{name:"Mensagem pelo WhatsApp 2",exact:true}).isVisible(),false);
  extraNewInbound=false;fixtureAttended=false;primaryAttended=false;preferredExtraFixture=false;await page.setViewportSize({width:1366,height:900});await page.goto(base+"/atendimento");await page.getByRole("complementary",{name:"Caixa de entrada",exact:true}).waitFor();
  // Both physical account queues show useful text, not the automatic operator header.
  previewFixture=true;largeQueue=false;
  for(const additional of [false,true]){
    preferredExtraFixture=additional;
    await page.setViewportSize({width:390,height:844});await page.goto(base+"/atendimento");
    const scope=page.getByRole("complementary",{name:additional?"Caixa de entrada do WhatsApp 2":"Caixa de entrada",exact:true});
    const row=scope.getByRole("button").filter({hasText:"ANDRÉA"}).filter({hasText:previewBody}).first();
    await row.waitFor();
    for(const [width,height] of [[320,640],[390,844],[430,932]]){
      await page.setViewportSize({width,height});
      assert.ok(await row.isVisible());
      assert.equal(await row.locator("[class*=contactAvatar]").innerText(),"A");
      assert.ok(!(await row.innerText()).includes("Polartech ❄️"));
      assert.ok(await row.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1));
      await row.click();
      const history=additional?page.getByRole("region",{name:"WhatsApp 2",exact:true}).getByRole("log"):page.getByLabel("Histórico da conversa",{exact:true});
      await history.waitFor();
      await history.getByText(/Operador Fictício - Polartech/).waitFor();
      await page.getByRole("button",{name:"Voltar à lista",exact:true}).click();
    }
  }
  previewFixture=false;preferredExtraFixture=false;largeQueue=true;
  await page.setViewportSize({width:1366,height:900});await page.goto(base+"/atendimento");
  await page.getByRole("complementary",{name:"Caixa de entrada",exact:true}).waitFor();
  console.log("AUDIT_QUEUE_PREVIEW_UNICODE_PASS");
  console.log("AUDIT_MOBILE_COMPACT_QUEUE_AND_THREAD_PASS");console.log("AUDIT_DIRECT_COMPLETE_REOPEN_PASS");console.log("AUDIT_SAFE_QUEUE_MENU_AND_DRAWER_PASS");

  const adminMenu=page.locator('summary[aria-label="Administração"]');
  await adminMenu.click();
  const nav=page.getByRole("navigation",{name:"Ferramentas administrativas",exact:true});
  await nav.waitFor();
  const adminBounds=await nav.boundingBox();
  assert.ok(adminBounds.width>=230&&adminBounds.x+adminBounds.width<=1366&&adminBounds.y>=0&&adminBounds.y+adminBounds.height<=900);
  const connectionButton=nav.getByRole("button",{name:"Conexão WhatsApp",exact:true});
  const accountsButton=nav.getByRole("button",{name:"Contas de WhatsApp",exact:true});
  assert.notEqual(await connectionButton.locator("svg").getAttribute("class"),await accountsButton.locator("svg").getAttribute("class"));
  await nav.getByRole("button",{name:"Lembretes",exact:true}).click();
  const reminderDate=page.getByPlaceholder("DD/MM/AAAA",{exact:true});
  await reminderDate.fill("31/12/2026");
  assert.equal(await reminderDate.inputValue(),"31/12/2026");
  console.log("AUDIT_REMINDERS_PTBR_PASS");
  await adminMenu.click();
  await connectionButton.click();
  const monitor=page.getByRole("region",{name:"Monitor de recebimento por conta",exact:true});
  const principalCard=monitor.locator('[data-connection-channel="principal"]');
  const secondaryCard=monitor.locator('[data-connection-channel="2"]');
  const conflictCard=monitor.locator('[data-connection-channel="3"]');
  const unusedCard=monitor.locator('[data-connection-channel="4"]');
  await principalCard.waitFor();
  assert.match(await principalCard.innerText(),/Geral.*\(11\) 91234-5678/s);
  assert.match(await principalCard.innerText(),/Conexão física principal/);
  assert.match(await principalCard.innerText(),/Caixa inicial da Central/);
  assert.match(await secondaryCard.innerText(),/Geral secundário fictício.*\(11\) 91234-5670/s);
  assert.match(await secondaryCard.innerText(),/Conexão física 2/);
  assert.doesNotMatch(await secondaryCard.innerText(),/Caixa inicial da Central/);
  const fmt=(at)=>new Date(at).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"});
  assert.ok((await principalCard.innerText()).includes(fmt(primaryInbound)));
  assert.ok((await secondaryCard.innerText()).includes(fmt(secondaryInbound)));
  assert.ok(!(await secondaryCard.innerText()).includes(fmt(primaryInbound)));
  assert.match(await conflictCard.innerText(),/Número não confirmado.*Número duplicado nos canais.*Não confirmada/s);
  assert.match(await unusedCard.innerText(),/Canal não configurado/);
  const diagnose=page.getByText("Recebimento e diagnóstico da conexão principal",{exact:true});
  await diagnose.click();
  const primaryButtons=page.locator("[data-whatsapp-connection] [data-whatsapp-primary]");
  assert.equal(await primaryButtons.count(),3);
  for(const button of await primaryButtons.all()){await button.waitFor();await readable(button,7);}
  await page.getByRole("button",{name:"Verificar recebimento",exact:true}).click();
  await page.getByText(/Última entrada registrada:/).waitFor();
  await diagnose.click();
  for(const [width,height] of [[1366,900],[1280,720],[390,844]]){
   await page.setViewportSize({width,height});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Conexões sem transbordamento");
   await readable(principalCard.locator("[class*='connectionState']"));
  }
  await page.setViewportSize({width:1366,height:900});
  await page.getByRole("button",{name:"Ativar tema claro",exact:true}).click();
  await readable(principalCard.locator("[class*='connectionState']"));
  await readable(conflictCard.locator("[class*='connectionState']"));
  await page.getByRole("button",{name:"Ativar tema escuro",exact:true}).click();
  assert.equal(connectionLearningMutations.length,0,"Monitor e aprendizagem são apenas leitura na fixture");
  console.log("AUDIT_CONNECTION_ACCOUNT_CARDS_PASS");
  console.log("AUDIT_WHATSAPP_CONNECTION_CONTRAST_PASS");
  await page.setViewportSize({width:390,height:844});
  await page.goto(base+"/atendimento");
  const mobileMenuToggle=page.getByRole("button",{name:"Abrir menu da central",exact:true});await mobileMenuToggle.waitFor();
  assert.equal(await adminMenu.isVisible(),false,"Administração permanece no menu recolhido do celular");
  await mobileMenuToggle.click();await adminMenu.waitFor();
  await adminMenu.click();
  await nav.waitFor();
  const mobileAdminBounds=await nav.boundingBox();
  assert.ok(mobileAdminBounds.x>=0&&mobileAdminBounds.y>=0&&mobileAdminBounds.x+mobileAdminBounds.width<=390&&mobileAdminBounds.y+mobileAdminBounds.height<=844,`Submenu Administração deve ficar no viewport: ${JSON.stringify(mobileAdminBounds)}`);
  await adminMenu.press("Escape");
  await nav.waitFor({state:"hidden"});
  await page.getByRole("button",{name:"Fechar menu",exact:true}).click();assert.equal(await mobileMenuToggle.getAttribute("aria-expanded"),"false");
  await page.setViewportSize({width:1366,height:900});
  console.log("AUDIT_ADMIN_MENU_PASS");


 await page.goto(base+"/atendimento/pendencias");
  await page.getByText("Geral fictício",{exact:true}).waitFor();
  assert.match(await page.getByRole("region",{name:"Fila do WhatsApp — todas as datas"}).innerText(),/9\s+aguardando resposta humana.*23\s+conversas consultadas/s);
  console.log("AUDIT_PENDING_SCOPE_PASS");
  // Independent compact IA/Admin redesign: full, empty, failed local fixtures.
  const compactViewport=async(verify)=>{for(const [width,height] of [[320,720],[390,844],[430,932],[1280,720],[1363,936]]){await page.setViewportSize({width,height});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Painel IA/Admin sem transbordamento em "+width);await verify(width,height);}};
  let pendingErrorFixture=false;
  const compactPendingURL=url=>url.pathname==="/api/atendimento/pendencias";
  await page.route(compactPendingURL,route=>pendingErrorFixture?route.fulfill({status:503,json:{error:"Resumo fictício indisponível."}}):route.fulfill({json:{today:date,tomorrow:date,generatedAt:new Date().toISOString(),complete:true,recentConfirmed:true,queue:{waiting:9,unassigned:7,total:23,complete:true},queueScope:{label:"Geral fictício",accountNumber:"5511912345678",channel:"2"},conversations:{total:3,items:Array.from({length:3},(_,i)=>({kind:"conversation",reference:"conv"+i,title:"Cliente fictício "+i,detail:"09:00 • Geral • sem responsável",urgent:i===0}))},quotes:{total:1,items:[{kind:"quote",reference:"or-c",title:"Orçamento teste fictício",detail:"Validade vencida"}]},visits:{total:1,items:[{kind:"visit",reference:"os-c",title:"Visita teste fictícia",detail:"14:00 • presença não confirmada"}]}}}));
  await page.goto(base+"/atendimento/pendencias");
  const pendingRows=page.locator("[data-compact-pending-list] li");
  await pendingRows.first().waitFor();
  assert.equal(await pendingRows.count(),5);
  await page.getByRole("button",{name:"Urgentes na lista 1",exact:true}).click();
  assert.equal(await pendingRows.count(),1);
  assert.match(await pendingRows.first().innerText(),/CLIENTE FICTÍCIO 0.*Prioridade/s);
  await page.getByRole("button",{name:"Todas 5",exact:true}).click();
  assert.equal(await pendingRows.count(),5);
  await compactViewport(async()=>assert.ok(await pendingRows.first().isVisible()));
  pendingErrorFixture=true;
  await page.getByRole("button",{name:"Atualizar pendências",exact:true}).click();
  await page.getByRole("alert").getByText("Resumo fictício indisponível.").waitFor();
  assert.equal(await pendingRows.count(),0);
  await page.unroute(compactPendingURL);
  await page.goto(base+"/atendimento/pendencias");
  await page.getByText("Nenhuma pendência acionável encontrada na janela do dia.",{exact:true}).waitFor();
  console.log("AUDIT_COMPACT_PENDING_PASS");

  const compactQueueURL=url=>url.pathname==="/api/atendimento"&&!url.searchParams.has("phone");
  const historyRows=Array.from({length:50},(_,i)=>({recipient:"551199999"+String(i).padStart(4,"0"),createdAt:new Date(Date.now()-i*60000).toISOString(),status:i%2?"processing":"accepted",...(i===3?{error:"Observação de teste"}:{})}));
  const fiftyFlows=Array.from({length:50},(_,i)=>({...queue.settings.flows[0],id:"compact-flow-"+i,name:"Fluxo fictício completo "+String(i+1).padStart(2,"0"),enabled:i%2===0}));
  await page.route(compactQueueURL,route=>route.request().method()==="GET"?route.fulfill({json:{...queue,history:historyRows,settings:{...queue.settings,flows:fiftyFlows}}}):route.fulfill({status:403,json:{error:"Fixture: writes disabled"}}));
  await page.setViewportSize({width:1363,height:936});
  await page.goto(base+"/atendimento");
  await page.getByRole("button",{name:"Automações",exact:true}).click();
  await page.getByRole("button",{name:"Fluxos de conversa",exact:true}).click();
  const flowRows=page.locator("[data-compact-flow-list] article");
  await flowRows.first().waitFor();
  assert.equal(await flowRows.count(),50);
  await compactViewport(async(width,height)=>{
    const row=await flowRows.first().boundingBox();
    assert.ok(row&&row.width<=width&&row.height<=110,"Linha compacta de regra: "+JSON.stringify(row));
    await flowRows.first().getByRole("checkbox",{name:"Ativo",exact:true}).waitFor();
  });
  const menuFlow=flowRows.first().locator("summary[aria-label^='Mais ações de']");
  await menuFlow.click();
  assert.equal(await flowRows.first().getByRole("button",{name:"Duplicar como pausado",exact:true}).isEnabled(),false,"50 regras preservam limite de duplicação");
  await flowRows.first().getByRole("button",{name:"Diminuir prioridade",exact:true}).click({trial:true});
  await menuFlow.click();
  assert.equal(await flowRows.first().getByRole("button",{name:"Duplicar como pausado",exact:true}).isVisible(),false);
  await page.getByRole("button",{name:"Monitor de execução",exact:true}).click();
  await page.locator("[data-compact-ia-monitor]").waitFor();
  await compactViewport(async()=>assert.ok(await page.locator("[data-compact-ia-monitor]").isVisible()));
  await page.getByRole("button",{name:"Assistente da empresa",exact:true}).click();
  const iaCompact=page.getByRole("navigation",{name:"Seções do assistente",exact:true});
  await page.locator("[data-compact-readiness-list] article").first().waitFor();
  await compactViewport(async()=>{
    for(const view of ["Monitoramento","Regras e respostas","Serviços autorizados","Equipe e horários","Testes e piloto","Aprendizado"]){
      await iaCompact.getByRole("button",{name:view,exact:true}).click();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),view+" sem transbordamento");
    }
  });
  const learningCompact=page.locator("[data-compact-learning] article[data-learning-state]").first();
  await learningCompact.locator("summary").click();
  await learningCompact.getByRole("button",{name:"Confirmar revisão",exact:true}).waitFor();
  await learningCompact.locator("summary").click();
  assert.equal(await learningCompact.getByRole("button",{name:"Confirmar revisão",exact:true}).isVisible(),false);
  await page.setViewportSize({width:1363,height:936});
  await adminMenu.click();
  await nav.getByRole("button",{name:"Lembretes",exact:true}).click();
  const reminderRows=page.locator("[data-compact-reminder-list] li");
  await reminderRows.first().waitFor();
  assert.equal(await reminderRows.count(),50);
  await compactViewport(async()=>assert.ok(await reminderRows.first().isVisible()));
  await page.getByPlaceholder("Filtrar destinatário",{exact:true}).fill(historyRows[0].recipient);
  assert.equal(await reminderRows.count(),1);
  await page.getByPlaceholder("Filtrar destinatário",{exact:true}).fill("inexistente");
  await page.getByText("Nenhum registro corresponde aos filtros.",{exact:true}).waitFor();
  await page.setViewportSize({width:1363,height:936});
  await adminMenu.click();
  await connectionButton.click();
  const compactConnections=page.locator("[data-compact-connection-list] article");
  await compactConnections.first().waitFor();
  assert.equal(await compactConnections.count(),4);
  await compactViewport(async()=>assert.equal(await compactConnections.count(),4));
  await compactConnections.first().getByText("Detalhes da verificação",{exact:true}).click();
  await compactConnections.first().getByText(/Consulta:/).waitFor();
  assert.equal(connectionLearningMutations.length,0);
  await page.unroute(compactQueueURL);
  console.log("AUDIT_COMPACT_IA_ADMIN_PASS");

  // Cadeado e troca de operador: todas as solicitações são interceptadas.
  await page.goto(base+"/atendimento");
  const lock=page.getByRole("button",{name:"Bloquear sistema ou trocar usuário",exact:true});
  await lock.waitFor({state:"visible"});
  const lockBounds=await lock.boundingBox();assert.ok(lockBounds.width<=36&&lockBounds.height<=36,"Cadeado compacto no desktop");
  await lock.click();
  await page.getByRole("heading",{name:"Acessar o ProAR"}).waitFor({state:"visible"});
  assert.equal(lockRequested,1);
  const remember=page.getByRole("checkbox",{name:"Lembrar de mim neste dispositivo"});
  await page.getByPlaceholder("Digite seu e-mail ou usuário").fill("fixture");
  await page.getByPlaceholder("Digite sua senha").fill("fixture-not-real");
  await remember.uncheck();
  await page.getByRole("button",{name:"Entrar no sistema"}).click();
  await page.getByRole("alert").filter({hasText:"Credencial fictícia recusada."}).waitFor();
  assert.equal(fixtureLoginRequests.at(-1).remember,false);
  await remember.check();
  await Promise.all([page.waitForResponse(res=>res.url().endsWith("/api/auth")&&res.request().method()==="POST"),page.getByRole("button",{name:"Entrar no sistema"}).click()]);
  assert.equal(fixtureLoginRequests.at(-1).remember,true);
  console.log("AUDIT_SESSION_LOCK_REMEMBER_PASS");
 }catch(error){await page.screenshot({path:"/tmp/proar-layout-fixtures/audit-mobile-attendance-failure.png"});console.error("AUDIT_MOBILE_ATTENDANCE_FAILURE",(await page.locator("body").innerText()).slice(0,2300));throw error;}
 await context.close();
}finally{await browser.close();}
