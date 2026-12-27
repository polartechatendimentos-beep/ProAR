import test from "node:test";
import assert from "node:assert/strict";
import {mediaSmokeAllowed,runMediaSmoke} from "../lib/proar-media-smoke.ts";
const approved={environment:"preview",admin:true,canWrite:true,companyId:"test",header:"test",origin:"https://preview.test",expectedOrigin:"https://preview.test",fetchSite:"same-origin",confirmed:true,kind:"audio"};
const credential={apiKey:"synthetic-key-never-sent",source:"company"};
test("only an authenticated same-origin preview administrator can test fixed fixtures",()=>{
 assert.equal(mediaSmokeAllowed(approved),true);
 for(const change of [{environment:"production"},{admin:false},{canWrite:false},{header:"other"},{origin:"https://other.test"},{fetchSite:"cross-site"},{confirmed:false},{kind:"uploaded-file"}])assert.equal(mediaSmokeAllowed({...approved,...change}),false);
});
test("synthetic audio uses the actual adapter and assesses expected text, not HTTP acceptance",async()=>{
 const accepted=async(url,init)=>{assert.match(url,/audio\/transcriptions$/);assert.equal(init.body.get("file").type,"audio/mpeg");assert.ok(init.body.get("file").size>1000);return Response.json({text:"This is a test. The air conditioner is not cooling."});};
 assert.equal((await runMediaSmoke("audio",credential,accepted)).passed,true);
 assert.equal((await runMediaSmoke("audio",credential,async()=>Response.json({text:"wrong text"}))).passed,false);
 assert.equal((await runMediaSmoke("audio",credential,async()=>new Response(null,{status:429}))).status,"rate_limited");
});
test("synthetic label/display fixtures use actual vision adapter and verify literals",async()=>{
 const labels=async(url,init)=>{assert.match(url,/responses$/);const body=JSON.parse(init.body);assert.equal(body.store,false);assert.match(body.input[0].content[1].image_url,/^data:image\/png;base64,/);return Response.json({status:"completed",output_text:JSON.stringify({kind:"label",fields:{model:"PT-X123",capacityBtus:"12000"},displayCode:""})});};
 assert.equal((await runMediaSmoke("label",credential,labels)).passed,true);
 const display=async()=>Response.json({status:"completed",output_text:JSON.stringify({kind:"display",fields:{},displayCode:"E7"})});
 assert.equal((await runMediaSmoke("display",credential,display)).passed,true);
 assert.equal((await runMediaSmoke("label",credential,display)).passed,false);
 assert.equal((await runMediaSmoke("label",{...credential,source:"environment"},labels)).status,"credential_unavailable");
});
