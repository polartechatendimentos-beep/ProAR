import assert from "node:assert/strict";
import {test} from "node:test";
import {parseFollowup} from "../lib/automation-lifecycle-v23.ts";
const fixture={kind:"billing",sourceId:"f1",customerId:"c1",revision:0,requestId:"a1234567-1234-1234-1234-123456789abc",decision:"deferred",reviewOn:"2027-01-01",confirmed:true};
test("requires explicit decision, revision and valid review date",()=>{
 assert.equal(parseFollowup(fixture).decision,"deferred");
 for(const change of [{confirmed:false},{revision:-1},{revision:1.2},{reviewOn:"2027-02-30"},{reviewOn:null},{decision:"send"},{kind:"other"},{kind:["billing"]},{phone:"extra"},{decision:"blocked"}])assert.throws(()=>parseFollowup({...fixture,...change}));
 assert.equal(parseFollowup({...fixture,decision:"blocked",reviewOn:null}).reviewOn,null);
});
