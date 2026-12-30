import test from "node:test";
import assert from "node:assert/strict";
import {additionalReplyOriginState} from "../lib/whatsapp-account-origin.ts";
const origin={channel:"2",instance:"fixture",accountNumber:"5517999000000"};
const connected={state:"open",accountNumber:origin.accountNumber,verifiedInstance:origin.instance};
const chat={channelId:"2",messages:[{direction:"in",origin}]};
test("secondary inbox blocks wrong physical account and instance even for a matching recipient",()=>{
 assert.equal(additionalReplyOriginState(chat,"2",connected),"verified");
 assert.equal(additionalReplyOriginState(chat,"2",{...connected,accountNumber:"5517999000001"}),"mismatch");
 assert.equal(additionalReplyOriginState(chat,"2",{...connected,verifiedInstance:"wrong"}),"mismatch");
 assert.equal(additionalReplyOriginState(chat,"3",connected),"mismatch");
 assert.equal(additionalReplyOriginState(chat,"2",null),"unconfirmed");
 assert.equal(additionalReplyOriginState(chat,"2",{...connected,state:"close"}),"unconfirmed");
 assert.equal(additionalReplyOriginState(chat,"2",{...connected,verifiedInstance:undefined}),"unconfirmed");
 assert.equal(additionalReplyOriginState({...chat,messages:[{direction:"in"}]},"2",connected),"legacy");
 assert.equal(additionalReplyOriginState({...chat,messages:[{direction:"in",origin},{direction:"out",origin:{...origin,accountNumber:"5517999000001"}}]},"2",connected),"mismatch");
});
