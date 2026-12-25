import test from "node:test";
import assert from "node:assert/strict";
import {pushSlotStorageId,choosePushSlot,activePushSlots,PUSH_DEVICE_LIMIT,pushLeaseExpiry,pushLeaseHours} from "../lib/inbox-push-devices.ts";
import {readFileSync} from "node:fs";
const cell={actor:"admin",endpoint:"cell",until:1000},pc={actor:"admin",endpoint:"pc",until:1000},now=100;
test("two independent storage keys retain the original pilot registration",()=>{
 assert.equal(PUSH_DEVICE_LIMIT,2);assert.equal(pushSlotStorageId("base",0),"base");assert.notEqual(pushSlotStorageId("base",1),"base");assert.throws(()=>pushSlotStorageId("base",2));
});
test("second device takes a free slot, renewal preserves slot, third cannot overwrite",()=>{
 const slots=[{slot:0,lease:cell},{slot:1,lease:null}];
 assert.deepEqual(choosePushSlot(slots,"admin","pc",now),{slot:1,status:"new"});
 assert.deepEqual(choosePushSlot(slots,"admin","cell",now),{slot:0,status:"renew"});
 const full=[slots[0],{slot:1,lease:pc}];
 assert.deepEqual(choosePushSlot(full,"admin","third",now),{status:"full"});
 assert.equal(activePushSlots(full,"admin",now).length,2);
 assert.equal(activePushSlots(full,"another",now).length,0);
 assert.deepEqual(choosePushSlot(full,"another","cell",now),{status:"occupied"});
 assert.deepEqual(choosePushSlot(full,"admin","third",1001),{slot:0,status:"new"});
});
test("worker, webhook, test and revocation use exact slot and device",()=>{
 const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
 const store=read("lib/chatdesk-inbox-push-store.ts"),route=read("app/api/atendimento/webmail/push/route.ts"),ui=read("app/atendimento/InboxPushSettings.tsx");
 assert.match(store,/readDevices\(pushCompany\(\)\)/);assert.match(store,/devices\.map\(async data=>\{[^]*?runInboxPushSlot\(data,config\)/);assert.match(store,/devices\.map\(data=>notifyInboxInboundSlot/);
 assert.match(store,/read\(companyId,data\.slot\)/);assert.match(store,/row\.lease\?\.endpoint===checked&&row\.lease\.actor===actor/);
 assert.match(route,/revokeInboxPushDevice\(s\.a\.companyId,s\.a\.actor\.username,body\.endpoint\)/);
 assert.match(ui,/action:"disable",endpoint:sub\.endpoint/);assert.match(ui,/Ative em cada aparelho/);
});

test("longer device authorization requires explicit supported duration and never exceeds signed session",()=>{
 const now=1000,session=now+12*3600000;
 assert.equal(pushLeaseHours(undefined),1);
 assert.equal(pushLeaseExpiry(now,session,undefined),now+3600000);
 assert.equal(pushLeaseExpiry(now,session,4),now+4*3600000);
 assert.equal(pushLeaseExpiry(now,session,8),now+8*3600000);
 assert.equal(pushLeaseExpiry(now,now+90*60000,8),now+90*60000);
 for(const invalid of [0,12,24,"8",null,Infinity])assert.throws(()=>pushLeaseHours(invalid));
 assert.throws(()=>pushLeaseExpiry(now,now,4));
});
