import test from "node:test";
import assert from "node:assert/strict";
import {defaultChannelProfile,validateChannelProfile,pinnedChannelPilot} from "../lib/whatsapp-channel-profile.ts";
const now=Date.parse("2026-12-27T12:00:00Z"),at=new Date(now-1000).toISOString(),activatedAt=new Date(now-10000).toISOString();
const origin={channel:"2",instance:"fixture",accountNumber:"551721222806"},phone="5517999990000",settings={botEnabled:true,botActivatedAt:activatedAt,botTestPhone:phone};
const base=defaultChannelProfile("2"),pilot={...base,assistantPilot:{accountNumber:origin.accountNumber,instance:origin.instance,activatedAt}};
test("default off; exact account and instance, tenant test recipient and activation are required",()=>{
 const allowed=(profile=pilot,source=origin,conf=settings,to=phone,event=at,enabled=true)=>pinnedChannelPilot(profile,source,conf,to,event,enabled,now);
 assert.equal(allowed(),true);
 for(const result of [allowed(base),allowed(pilot,{...origin,channel:"3"}),allowed(pilot,{...origin,instance:"other"}),allowed(pilot,{...origin,accountNumber:"5517999999999"}),allowed(pilot,origin,{...settings,botEnabled:false}),allowed(pilot,origin,{...settings,botTestPhone:undefined}),allowed(pilot,origin,{...settings,botActivatedAt:undefined}),allowed(pilot,origin,settings,"5517999990001"),allowed(pilot,origin,settings,phone,activatedAt),allowed(pilot,origin,settings,phone,at,false)])assert.equal(result,false);
 assert.deepEqual(validateChannelProfile(base,"2"),base);
 assert.deepEqual(validateChannelProfile(pilot,"2"),pilot);
 assert.equal(validateChannelProfile({...pilot,assistantPilot:{...pilot.assistantPilot,accountNumber:"bad"}},"2").assistantPilot,undefined);
});
