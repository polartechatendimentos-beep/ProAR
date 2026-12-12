import assert from "node:assert/strict";
import {test} from "node:test";
import {verifyOfficialMarketingTemplate,verifyOfficialMarketingPhone} from "../lib/chatdesk-cloud-template-verification.ts";
const config={companyId:"fixture",phoneNumberId:"123456789",wabaId:"123456788",apiVersion:"v27.0",accessToken:"test",appSecret:"test"};
const approvedBody="Olá! Responda PARAR.",template={name:"preventiva",language:"pt_BR",approvedBody};
const match={name:template.name,language:"pt_BR",category:"MARKETING",status:"APPROVED",components:[{type:"BODY",text:approvedBody}]};
const check=(data)=>verifyOfficialMarketingTemplate(config,template,approvedBody,async(url,init)=>{assert.equal(new URL(url).hostname,"graph.facebook.com");assert.equal(init.method,"GET");assert.equal(init.redirect,"error");return Response.json(data);});
test("verifies exact approved static body and rejects mismatches and incomplete results",async()=>{
 assert.equal(await check({data:[match]}),"verified");
 assert.equal(await check({data:[{...match,status:"PENDING"}]}),"not_approved");
 assert.equal(await check({data:[{...match,category:"UTILITY"}]}),"not_approved");
 assert.equal(await check({data:[{...match,components:[{type:"BODY",text:"Outro texto"}]}]}),"not_approved");
 assert.equal(await check({data:[{...match,components:[...match.components,{type:"BUTTONS"}]}]}),"not_approved");
 assert.equal(await check({data:[match,match]}),"not_approved");
 assert.equal(await check({data:[match],paging:{next:"https://example.test"}}),"unavailable");
});

test("checks WABA membership without following pagination or exposing credentials",async()=>{
 const check=data=>verifyOfficialMarketingPhone(config,async(url,init)=>{
  const u=new URL(url);assert.equal(u.hostname,"graph.facebook.com");assert.equal(u.pathname,"/v27.0/123456788/phone_numbers");assert.equal(u.searchParams.get("fields"),"id");assert.equal(u.searchParams.has("access_token"),false);assert.equal(init.method,"GET");assert.equal(init.redirect,"error");return Response.json(data);
 });
 assert.equal(await check({data:[{id:config.phoneNumberId}]}),"verified");
 assert.equal(await check({data:[{id:"1234567890"}]}),"not_linked");
 assert.equal(await check({data:[{id:config.phoneNumberId},{id:config.phoneNumberId}]}),"unavailable");
 assert.equal(await check({data:[{id:config.phoneNumberId}],paging:{next:"https://example.test"}}),"unavailable");
 assert.equal(await check({data:[{id:42}]}),"unavailable");
});
