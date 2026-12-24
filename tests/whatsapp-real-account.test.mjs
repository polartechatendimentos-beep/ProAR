import test from "node:test";
import assert from "node:assert/strict";
import {hasLegacyWhatsAppHistory,manualWhatsAppOriginAllowed} from "../lib/whatsapp-account-origin.ts";
const commercial={channel:"2",instance:"fixture-2",accountNumber:"551721222806"};
const other={channel:"principal",instance:"fixture-1",accountNumber:"5517996736274"};
const legacy={channelId:"2",messages:[{id:"old",direction:"in",text:"Histórico antigo"}]};
const confirmed={channelId:"2",messages:[{id:"new",direction:"in",origin:commercial}]};
test("a changed or inverted live sender cannot reuse a draft or confirmation",()=>{
 assert.equal(manualWhatsAppOriginAllowed(confirmed,commercial,commercial.accountNumber,false),true);
 assert.equal(manualWhatsAppOriginAllowed(confirmed,commercial,other.accountNumber,true),false);
 assert.equal(manualWhatsAppOriginAllowed(confirmed,other,other.accountNumber,true),false);
 assert.equal(manualWhatsAppOriginAllowed(confirmed,{...commercial,accountNumber:undefined},commercial.accountNumber,true),false);
});
test("legacy messages remain unattributed and require explicit sender confirmation",()=>{
 assert.equal(hasLegacyWhatsAppHistory(legacy),true);
 assert.equal(manualWhatsAppOriginAllowed(legacy,commercial,commercial.accountNumber,false),false);
 assert.equal(manualWhatsAppOriginAllowed(legacy,commercial,commercial.accountNumber,true),true);
 assert.equal(legacy.messages[0].origin,undefined);
 assert.equal(manualWhatsAppOriginAllowed({...legacy,messages:[]},commercial,commercial.accountNumber,false),true);
});
