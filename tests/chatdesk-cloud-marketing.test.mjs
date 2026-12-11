import assert from "node:assert/strict";
import {test} from "node:test";
import {createHmac} from "node:crypto";
import {cloudTemplateRequest,submitCloudMarketingTemplate,parseCloudReceipts} from "../lib/chatdesk-cloud-marketing.ts";
const config={companyId:"fixture",phoneNumberId:"123456789",wabaId:"123456788",apiVersion:"v27.0",accessToken:"fixture-token",appSecret:"fixture-secret"};
const template={name:"preventiva",language:"pt_BR",approvedBody:"Quer saber mais? Responda PARAR."},phone="5517999990000";
test("official transport only accepts exact static approved content and checks authorization",async()=>{
 const req=cloudTemplateRequest(config,phone,template,template.approvedBody);
 assert.equal(req.url,"https://graph.facebook.com/v27.0/123456789/messages");
 assert.equal(req.body.type,"template");assert.equal(req.body.template.language.code,"pt_BR");
 assert.throws(()=>cloudTemplateRequest(config,phone,template,"Outro texto"));
 let calls=0;
 const fake=async(url,init)=>{calls++;assert.equal(url,req.url);assert.equal(init.redirect,"error");return Response.json({messages:[{id:"wamid.fixture=="}]});};
 assert.deepEqual(await submitCloudMarketingTemplate(config,phone,template,template.approvedBody,async()=>false,fake),{status:"blocked"});
 assert.equal(calls,0);
 assert.deepEqual(await submitCloudMarketingTemplate(config,phone,template,template.approvedBody,async()=>true,fake),{status:"accepted",providerMessageId:"wamid.fixture=="});
 assert.equal(calls,1);
 assert.deepEqual(await submitCloudMarketingTemplate(config,phone,template,template.approvedBody,async()=>true,async()=>{throw Error("timeout");}),{status:"unknown"});
});
test("receipt signature and WABA/phone scope must match",()=>{
 const payload={object:"whatsapp_business_account",entry:[{id:config.wabaId,changes:[{field:"messages",value:{metadata:{phone_number_id:config.phoneNumberId},statuses:[{id:"wamid.fixture==",status:"delivered",recipient_id:phone,timestamp:"1796904000"}]}}]}]};
 const raw=Buffer.from(JSON.stringify(payload)),sig="sha256="+createHmac("sha256",config.appSecret).update(raw).digest("hex");
 assert.equal(parseCloudReceipts(raw,sig,config)[0].status,"delivered");
 assert.deepEqual(parseCloudReceipts(raw,sig,{...config,phoneNumberId:"99999999"}),[]);
 assert.throws(()=>parseCloudReceipts(raw,"sha256="+"0".repeat(64),config));
});
