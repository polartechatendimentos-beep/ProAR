import test from "node:test";
import assert from "node:assert/strict";
import {preparePhotoEvidence,validLabelPhoto,validateLabelReading,attachReviewedPhotoEvidence,reviewedPhotoReading,labelFields} from "../lib/proar-attendance-photo-evidence.ts";
import {readTenantLabelPhoto} from "../lib/proar-tenant-label-vision.ts";
import {displayChatMessage,chatQueueSummary} from "../lib/chatdesk-local.ts";
const companyId="fixture",phone="5511999990300",origin={channel:"2",instance:"test",accountNumber:"5511999990301"},now=Date.parse("2026-12-26T22:00:00Z"),at=new Date(now).toISOString(),message={id:"photo-id",direction:"in",origin,at,mediaKind:"foto",text:"Mensagem sem texto. Consulte o anexo no WhatsApp."};
const photo={bytes:Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,0]),mime:"image/png",kind:"foto"};
const chat={companyId,phone,channelId:"2",name:"Fictício",sector:"Técnico",stage:"Novo contato",assignee:"",optOut:false,botPaused:true,revision:1,requests:[],updatedAt:at,messages:[message]};
const input={companyId,chat,origin,messageId:message.id,enabled:true,authorized:true,now};
const raw={kind:"label",fields:{brand:"Gree",model:"MODELO-FICTICIO",capacityBtus:"12000",serialNumber:"ilegível",voltage:"220 V",extra:"não deve passar"},displayCode:""};
test("photo and display reading preserve only explicit allowlisted text, never infer or create a diagnosis",()=>{
 assert.deepEqual(validateLabelReading(raw),{kind:"label",fields:{brand:"Gree",model:"MODELO-FICTICIO",capacityBtus:"12000",voltage:"220 V"}});
 assert.deepEqual(validateLabelReading({kind:"label",fields:{capacityBtus:"12k",brand:"não informado"}}),{kind:"unreadable",fields:{}});
 assert.deepEqual(validateLabelReading({kind:"display",fields:{brand:"inventada"},displayCode:"E4"}),{kind:"display",fields:{},displayCode:"E4"});
 assert.deepEqual(validateLabelReading({kind:"other",fields:{brand:"unrelated"}}),{kind:"other",fields:{}});
 assert.equal(validateLabelReading({kind:"malicious",fields:{}}),null);
});
test("only bounded JPEG/PNG/WebP accepted; SVG or MIME mismatch never sent",()=>{
 assert.equal(validLabelPhoto(photo),true);assert.equal(validLabelPhoto({...photo,mime:"image/jpeg"}),false);assert.equal(validLabelPhoto({...photo,mime:"image/svg+xml"}),false);assert.equal(validLabelPhoto({...photo,bytes:new Uint8Array(4*1024*1024+1)}),false);
});
test("draft and reviewed photo remain exact company/contact/instance bound; no original text overwritten",async()=>{
 let calls=0;const deps={provider:"fixture-vision",verifyOrigin:async()=>true,readAttachment:async()=>photo,readLabel:async()=>{calls++;return raw;}};
 for(const i of [{...input,authorized:false},{...input,enabled:false},{...input,companyId:"wrong"},{...input,origin:{...origin,channel:"principal"}},{...input,chat:{...chat,optOut:true}}])assert.equal(await preparePhotoEvidence(i,deps),null);
 assert.equal(calls,0);
 const draft=await preparePhotoEvidence(input,deps);assert.equal(draft.status,"review_required");assert.equal(calls,1);assert.equal(chat.messages[0].photoEvidence,undefined);
 assert.equal(attachReviewedPhotoEvidence({...chat,phone:"5511999990390"},draft,"reviewer",raw,now),null);
 const approved=attachReviewedPhotoEvidence(chat,draft,"reviewer",raw,now);assert.equal(approved.messages[0].text,message.text);assert.equal(reviewedPhotoReading(approved,message.id,origin).fields.brand,"Gree");assert.equal(reviewedPhotoReading(approved,message.id,{...origin,instance:"other"}),null);
 const hidden={...approved.messages[0],hiddenLocally:{at,by:"reviewer"}};assert.equal(reviewedPhotoReading({...approved,messages:[hidden]},message.id,origin),null);assert.equal(displayChatMessage(hidden).photoEvidence,undefined);assert.equal(chatQueueSummary(approved).messages[0].photoEvidence,undefined);
});
test("provider contract uses the existing vision path, strict schema, no conversation identity, no global credential",async()=>{
 let calls=0;const credential={apiKey:"synthetic",source:"company"},fake=async(url,opts)=>{
  calls++;assert.equal(url,"https://api.openai.com/v1/responses");const body=JSON.parse(opts.body);assert.equal(body.store,false);assert.equal(body.text.format.strict,true);assert.deepEqual(body.text.format.schema.properties.fields.required,[...labelFields]);assert.equal(body.input[0].content[1].image_url.startsWith("data:image/png;base64,"),true);assert.doesNotMatch(JSON.stringify(body),new RegExp(phone));
  return new Response(JSON.stringify({status:"completed",output:[{content:[{type:"output_text",text:JSON.stringify(raw)}]}]}),{status:200});
 };
 assert.equal((await readTenantLabelPhoto({...credential,source:"environment"},photo,fake)).status,"credential_unavailable");
 assert.equal((await readTenantLabelPhoto(credential,{...photo,mime:"image/svg+xml"},fake)).status,"invalid_photo");
 assert.equal(calls,0);
 const r=await readTenantLabelPhoto(credential,photo,fake);assert.equal(r.status,"review_required");assert.equal(r.reading.fields.brand,"Gree");assert.equal(calls,1);
 assert.equal((await readTenantLabelPhoto(credential,photo,async()=>new Response("provider private error",{status:401}))).status,"credential_unavailable");
});
