import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {prospectAccountFor,polartechWhatsAppNumbers,generalInboxNumber,purposeLabel,isDedicatedProspectNumber} from "../lib/proar-whatsapp-purpose.ts";
import {prospectFolderReply} from "../lib/chatdesk-prospect-reply.ts";
const company="polartech-pri",general=polartechWhatsAppNumbers.general,commercial=polartechWhatsAppNumbers.prospecting;
test("prospecção segue exatamente o número real mesmo com as instâncias invertidas",()=>{
 const swapped=[{channel:"principal",accountNumber:commercial},{channel:"2",accountNumber:general}];
 assert.equal(prospectAccountFor(company,swapped).channel,"principal");
 const reversed=[{channel:"principal",accountNumber:general},{channel:"2",accountNumber:commercial}];
 assert.equal(prospectAccountFor(company,reversed).channel,"2");
 assert.equal(generalInboxNumber(company,commercial),general);
 assert.equal(purposeLabel(company,commercial),"Prospecção");assert.equal(purposeLabel(company,general),"Geral");
 assert.equal(isDedicatedProspectNumber(company,commercial),true);
 assert.equal(isDedicatedProspectNumber("other",commercial),false);
});
test("quando comercial indisponível, duplicado ou desconectado não usa Geral nem outro número",()=>{
 assert.equal(prospectAccountFor(company,[{channel:"principal",accountNumber:general},{channel:"2"}]),undefined);
 assert.equal(prospectAccountFor(company,[{channel:"principal",accountNumber:commercial,conflict:true}]),undefined);
 assert.equal(prospectAccountFor(company,[{channel:"principal",accountNumber:commercial},{channel:"2",accountNumber:commercial}]),undefined);
 assert.equal(prospectAccountFor(company,[{channel:"principal",accountNumber:general},{channel:"2",accountNumber:"5517999999999"}]),undefined);
 assert.equal(prospectAccountFor("other",[{channel:"principal",accountNumber:general}]).accountNumber,general);
});
test("resposta de folder no WhatsApp comercial adicional mantém vínculo isolado e não atribui ao Geral",()=>{
 const origin={channel:"2",instance:"commercial",accountNumber:commercial};
 const folder={direction:"out",id:"f",providerMessageId:"p",status:"accepted",at:"2026-12-27T11:00:00Z",origin,prospectFolder:{planId:"plan",leadId:"lead",planName:"Drogarias"}};
 const reply={direction:"in",id:"r",replyToId:"p",at:"2026-12-27T11:01:00Z",origin,text:"Tenho interesse"};
 const chat={companyId:company,phone:"5517991111111",channelId:"2",optOut:false,messages:[folder,reply]};
 assert.equal(prospectFolderReply(chat,company,commercial,"r")?.interest,true);
 assert.equal(prospectFolderReply(chat,company,general,"r"),null);
 assert.equal(prospectFolderReply({...chat,channelId:"3"},company,commercial,"r"),null);
});
test("campanha resolve canal confirmado e bloqueios cruzados; bot geral não usa número dedicado",()=>{
 const file=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const media=file("app/api/atendimento/midia/route.ts"),review=file("app/api/atendimento/prospeccao/campanhas/route.ts"),consent=file("app/api/atendimento/consentimento-marketing/route.ts");
 const web=file("app/api/whatsapp/web/events/[companyId]/route.ts"),extra=file("app/api/whatsapp/channels/events/[companyId]/[channel]/route.ts"),jobs=file("lib/evolution-jobs.ts");
 assert.match(media,/prospectWhatsAppOrigin\(access.companyId\)/);
 assert.match(media,/prospectSender.accountNumber!==data.get\("expectedAccountNumber"\)/);
 assert.match(media,/isWhatsAppMarketingBlocked\(access.companyId,phone\)/);
 assert.match(review,/readChat\(access.companyId,phone,sender.storageChannel\)/);
 assert.match(consent,/m.origin.accountNumber===sender.accountNumber|m.origin\?\.accountNumber===sender.accountNumber/);
 assert.match(web,/if\(isDedicatedProspectNumber\(companyId,origin.accountNumber\)\)continue/);
 assert.match(extra,/!isDedicatedProspectNumber\(companyId,origin.accountNumber\)/);
 assert.match(jobs,/sender.accountNumber!==polartechWhatsAppNumbers.general/);
});
