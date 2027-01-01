import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {scanUnifiedChannel,compareUnifiedPriority,validUnifiedSnapshot,unifiedMaxPages} from "../lib/chatdesk-unified-scan.ts";
import {mergeWhatsAppRows} from "../lib/whatsapp-multi-inbox.ts";
import {chatQueueSummary} from "../lib/chatdesk-local.ts";
const companyId="fixture",now=Date.parse("2027-01-01T15:00:00Z");
const row=(i,channel="2",extra={})=>({companyId,phone:"55179999"+String(i).padStart(5,"0"),channelId:channel==="principal"?undefined:channel,name:"CLIENTE "+i,sector:"Geral",stage:"Novo contato",revision:1,assignee:"",messages:[{id:"m"+i,direction:"in",text:"Olá",at:new Date(now-i*60000).toISOString()}],requests:[],updatedAt:new Date(now-i*60000).toISOString(),botPaused:true,optOut:false,...extra});
const page=(items,hasMore,nextOffset,channel="2")=>({companyId,channel,items,hasMore,nextOffset});
test("initial two pages find older customers, empty permission-filtered pages still advance, deeper scans bounded",async()=>{
 let called=[];const read=async offset=>{called.push(offset);return offset===0?page(Array.from({length:50},(_,i)=>row(i)),true,50):offset===50?page([],true,100):page([row(100)],false,101);};
 const first=await scanUnifiedChannel(read,companyId,"2");
 assert.deepEqual(called,[0,50]);assert.equal(first.items.length,50);assert.equal(first.hasMore,true);
 called=[];const deep=await scanUnifiedChannel(read,companyId,"2",4);assert.deepEqual(called,[0,50,100]);assert.equal(deep.items.at(-1).phone,row(100).phone);assert.equal(deep.hasMore,false);
 called=[];const bounded=await scanUnifiedChannel(async offset=>{called.push(offset);return page([],true,offset+50);},companyId,"2",999);assert.equal(called.length,unifiedMaxPages);assert.equal(bounded.hasMore,true);
});
test("separate channels with same phone; duplicate or wrong tenant is never merged silently",async()=>{
 const old=row(1),newer={...old,revision:2,name:"NOVO"};
 const a=await scanUnifiedChannel(async off=>off===0?page([old,{...row(2),companyId:"other"},{...row(3),channelId:"3"}],true,50):page([newer],false,51),companyId,"2");
 assert.equal(a.unstable,true);assert.equal(a.items.length,1);assert.equal(a.items[0].name,"NOVO");
 const b=await scanUnifiedChannel(async()=>page([row(1,"principal")],false,1,"principal"),companyId,"principal");
 assert.equal(mergeWhatsAppRows([a,b]).length,2);
 assert.equal(validUnifiedSnapshot({...a,companyId},companyId,"2",2),true);
 assert.equal(validUnifiedSnapshot({...a,companyId:"other"},companyId,"2",2),false);
 assert.equal(validUnifiedSnapshot({...a,companyId},companyId,"principal",2),false);
});
test("partial read preserves confirmed first page and stops invalid cursors",async()=>{
 const failed=await scanUnifiedChannel(async off=>{if(off)throw Error();return page([row(0)],true,50);},companyId,"2");
 assert.equal(failed.failed,true);assert.equal(failed.items.length,1);assert.equal(failed.hasMore,true);
 const noProgress=await scanUnifiedChannel(async()=>page([row(0)],true,0),companyId,"2");
 assert.equal(noProgress.unstable,true);assert.equal(noProgress.pages,1);
 const forged=await scanUnifiedChannel(async()=>({...page([row(0)],false,1),companyId:"other"}),companyId,"2");
 assert.equal(forged.failed,true);assert.equal(forged.items.length,0);
});
test("urgent and overdue conversations rise over newer pinned contacts; opted-out never outranks active waiting",()=>{
 const urgent=row(5,"2",{intake:{urgent:true}}),due=row(4,"2",{followUpTask:{status:"Pendente",dueAt:new Date(now-60000).toISOString()}}),pinned=row(1,"2",{pinnedAt:new Date(now).toISOString()}),blocked=row(10,"2",{optOut:true,intake:{urgent:true}});
 const rows=[pinned,blocked,due,urgent].map(chat=>({channel:"2",chat})).sort((a,b)=>compareUnifiedPriority(a,b,now));
 assert.deepEqual(rows.map(r=>r.chat.phone),[urgent,due,pinned,blocked].map(c=>c.phone));
});
test("read-only endpoint bounds depth and uses exact authorized company and channel, summarizing names once",async()=>{
 const source=stripTypeScriptTypes(await readFile(new URL("../app/api/atendimento/fila/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 let calls=[],names=0;
 const route=runInNewContext(source+"\n({GET})",{NextResponse:{json:Response.json},chatAccess:()=>({companyId,actor:{admin:true}}),assertActiveWhatsAppCompany:async()=>{},additionalChannel:v=>v,scanUnifiedChannel,unifiedInitialPages:2,unifiedMaxPages,chatQueueSummary,listFullVisibleChats:async(c,a,offset,size,channel)=>{assert.equal(c,companyId);assert.equal(channel,"2");assert.equal(size,50);calls.push(offset);return offset===0?{items:[row(0)],hasMore:true,nextOffset:50}:{items:[row(51)],hasMore:false,nextOffset:51};},directoryNamesForVisibleChats:async(a,chats)=>{names++;return chats;}});
 const request=(depth="2",channel="2",company=companyId)=>({headers:new Headers({"X-Proar-Company-ID":company}),nextUrl:new URL("https://fixture.test/api/atendimento/fila?channel="+channel+"&depth="+depth)});
 const result=await route.GET(request());assert.equal(result.status,200);const data=await result.json();assert.equal(data.items.length,2);assert.equal(data.channel,"2");assert.deepEqual(calls,[0,50]);assert.equal(names,1);
 assert.equal((await route.GET(request("7"))).status,400);assert.equal((await route.GET(request("2","x"))).status,400);assert.equal((await route.GET(request("2","2","wrong"))).status,403);assert.equal(calls.length,2);
});
