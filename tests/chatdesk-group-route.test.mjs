import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import vm from "node:vm";
import test from "node:test";
import {evolutionGroupHistory} from "../lib/chatdesk-events.ts";

test("histórico administrativo usa conexão da empresa em cada página e restringe o grupo",async()=>{
  const source=await readFile(new URL("../app/api/atendimento/grupos/route.ts",import.meta.url),"utf8");
  const group="123456@g.us";
  const calls=[];
  const sandbox={
    NextResponse:{json:(body,{status})=>({body,status})},chatAccess:req=>req.access,
    assertActiveWhatsAppCompany:async()=>{},evolutionConnection:async company=>({config:{instance:company}}),
    evolutionGroupHistory,
    evolutionRequestWithConfig:async(config,path,payload)=>{
      calls.push([config.instance,path,payload.page,payload.where.key.remoteJid]);
      const row={key:{id:"shared",remoteJid:group,fromMe:true},messageTimestamp:1700000000,message:{conversation:config.instance}};
      return {messages:{pages:2,records:[row,{...row,key:{...row.key,id:"other",remoteJid:"987654@g.us"}}]}};
    },
  };
  vm.runInNewContext(stripTypeScriptTypes(source.replace(/^import .*$/gm,"").replace("export async function GET","async function GET")),sandbox);
  const get=(company,admin,page)=>sandbox.GET({access:{companyId:company,actor:{admin}},nextUrl:new URL("https://fixture.invalid/?id="+group+"&page="+page)});
  assert.equal((await get("A",false,2)).status,403);
  assert.equal((await get("A",true,0)).status,400);
  assert.equal(calls.length,0);
  for(const company of ["A","B"]){
    for(const page of [1,2]){
      const result=await get(company,true,page);
      assert.equal(result.status,200);
      assert.deepEqual(result.body.messages.map(m=>m.text),[company]);
      assert.equal(result.body.nextPage,page===1?2:null);
      assert.deepEqual(calls.at(-1),[company,"chat/findMessages",page,group]);
    }
  }
});
