import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pushDeviceLabel,PUSH_DEVICE_LABELS} from "../lib/inbox-push-devices.ts";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("device labels only accept fixed display names and preserve old registrations",()=>{
 for(const name of PUSH_DEVICE_LABELS)assert.equal(pushDeviceLabel(name),name);
 for(const value of [undefined,null,{},123,"<script>","personal email"])assert.equal(pushDeviceLabel(value),"Outro");
});
test("remote revocation requires same origin, authenticated scope and exact lease version",()=>{
 const route=read("app/api/atendimento/webmail/push/route.ts"),store=read("lib/chatdesk-inbox-push-store.ts");
 assert.ok(route.indexOf("assertAuthOrigin(request)")<route.indexOf('body.action==="revoke_device"'));
 assert.match(route,/revokeInboxPushByKey\(s\.a\.companyId,s\.a\.actor\.username,body\.deviceKey,body\.leaseVersion\)/);
 assert.match(store,/row\.lease\?\.actor===actor&&deviceKey\(row\.lease\.endpoint\)===key/);
 assert.match(store,/leaseVersion\(data\.lease\)!==version/);
 assert.match(store,/await write\(data,null\)/);
});
test("device management requires confirmation and does not disable the current browser remotely",()=>{
 const ui=read("app/atendimento/InboxPushSettings.tsx");
 assert.match(ui,/revoking\?\.deviceKey!==device\.deviceKey/);
 assert.match(ui,/device\.deviceKey===localKey/);
 assert.match(ui,/Confirmar desativação/);
 assert.match(ui,/data\?\.revoked!==true/);
 assert.match(ui,/setNeedsCheck\(true\)/);
});
