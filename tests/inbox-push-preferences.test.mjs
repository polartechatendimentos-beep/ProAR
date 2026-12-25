import test from "node:test";
import assert from "node:assert/strict";
import {pushPreferences,hasPushChannels,samePushPreferences,filterAgendaSignals} from "../lib/inbox-push-preferences.ts";
import {readFileSync} from "node:fs";
test("old registrations keep their existing notifications, and disabled agenda is empty",()=>{
 assert.deepEqual(pushPreferences({}),{includeWhatsApp:true,agendaCategories:[]});
 assert.deepEqual(pushPreferences({includeAgenda:true}),{includeWhatsApp:true,agendaCategories:["today","upcoming","overdue"]});
});
test("invalid or ambiguous channel preferences are rejected before any delivery",()=>{
 for(const input of [{includeWhatsApp:"false"},{includeAgenda:true,agendaCategories:[]},{includeAgenda:false,agendaCategories:["overdue"]},{includeAgenda:true,agendaCategories:["today","today"]},{includeAgenda:true,agendaCategories:["random"]}])assert.throws(()=>pushPreferences(input));
 assert.equal(hasPushChannels(pushPreferences({includeWhatsApp:false}),false),false);
 assert.equal(hasPushChannels(pushPreferences({includeWhatsApp:false}),true),true);
});
test("agenda filters only selected categories with stable canonical order and exact comparison",()=>{
 const overdue=pushPreferences({includeWhatsApp:false,includeAgenda:true,agendaCategories:["overdue"]});
 assert.deepEqual(filterAgendaSignals([{category:"today",key:"1"},{category:"overdue",key:"2"},{category:"upcoming",key:"3"}],overdue),[{category:"overdue",key:"2"}]);
 const a=pushPreferences({includeAgenda:true,agendaCategories:["overdue","today"]});
 const b=pushPreferences({includeAgenda:true,agendaCategories:["today","overdue"]});
 assert.equal(samePushPreferences(a,b),true);
 assert.equal(samePushPreferences(overdue,a),false);
});
test("webhook and periodic polling respect device-level settings and consent is renewed explicitly",()=>{
 const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
 const store=read("lib/chatdesk-inbox-push-store.ts"),route=read("app/api/atendimento/webmail/push/route.ts"),ui=read("app/atendimento/InboxPushSettings.tsx");
 assert.match(store,/!mailOnly&&pushPreferences\(lease\).includeWhatsApp/);
 assert.match(store,/!pushPreferences\(lease\).includeWhatsApp/);
 assert.match(store,/filterAgendaSignals\(await snapshotAgenda/);
 assert.match(store,/current.whatsappUnavailable\|\|agendaUnavailable/);
 assert.match(route,/body.includeWhatsApp,body.agendaCategories/);
 assert.match(ui,/includeWhatsApp:whatsapp,includeAgenda:agenda,agendaCategories:agenda\?categories:\[\]/);
 assert.match(ui,/!validChannels\(mail\)/);
 assert.match(ui,/setConsent\(false\)/);
});
