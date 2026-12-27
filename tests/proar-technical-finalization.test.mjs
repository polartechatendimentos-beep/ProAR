import test from "node:test";
import assert from "node:assert/strict";
import {acceptedTechnicalRelayState,technicalDispatchMessageId} from "../lib/proar-technical-dispatch-history.ts";
const now=Date.parse("2026-12-27T15:00:00Z"),connection={channel:"2",instance:"fixture",accountNumber:"551721222806"},phone="5517999990000",id="a".repeat(64);
const record={companyId:"fixture",reference:"ABCDEF123456",revision:5,botId:"local:in",createdAt:now-1000,state:{companyId:"fixture",reference:"ABCDEF123456",connection,customerPhone:phone,recipientPhones:["5517999990001"],ownerPhone:"5517999990001",expiresAt:now+60000,processed:["draft","confirm"],pendingDispatch:{requestId:id,text:"Resposta fictícia",sourceEventId:"draft",confirmationEventId:"confirm",expiresAt:now+30000}}};
const message={id:technicalDispatchMessageId(id),direction:"out",actor:"technical-relay",text:"Resposta fictícia",status:"accepted",origin:connection,providerMessageId:"provider"};
const chat={companyId:"fixture",phone,channelId:"2",messages:[message]};
test("only persisted accepted exact original history clears pending; unknown results remain blocked",()=>{
 const state=acceptedTechnicalRelayState(record,chat,"provider",now);
 assert.equal(state.pendingDispatch,undefined);assert.equal(state.lastDispatch.requestId,id);assert.ok(record.state.pendingDispatch);
 for(const change of [{status:"unknown"},{providerMessageId:"other"},{origin:{...connection,channel:"principal"}},{text:"different"}])assert.equal(acceptedTechnicalRelayState(record,{...chat,messages:[{...message,...change}]},"provider",now),null);
 assert.equal(acceptedTechnicalRelayState(record,{...chat,channelId:"3"},"provider",now),null);
});
