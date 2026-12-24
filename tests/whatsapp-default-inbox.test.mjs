import test from "node:test";
import assert from "node:assert/strict";
import {resolveWhatsAppDefault} from "../lib/whatsapp-default-inbox.ts";
const general="551721222806",commercial="5517996736274";
test("the general number is primary even when physically connected to channel 2",()=>{
 const accounts=[{channel:"principal",accountNumber:commercial},{channel:"2",accountNumber:general}];
 assert.deepEqual(resolveWhatsAppDefault(general,accounts),{kind:"additional",channel:"2"});
 assert.deepEqual(resolveWhatsAppDefault(commercial,accounts),{kind:"principal"});
 assert.deepEqual(resolveWhatsAppDefault(undefined,accounts),{kind:"principal"});
});
test("a missing or duplicate owner never redirects the default to the other account",()=>{
 assert.deepEqual(resolveWhatsAppDefault(general,[{channel:"principal",accountNumber:commercial}]),{kind:"unavailable"});
 assert.deepEqual(resolveWhatsAppDefault(general,[{channel:"principal",accountNumber:general},{channel:"2",accountNumber:general}]),{kind:"unavailable"});
 assert.deepEqual(resolveWhatsAppDefault(general,[{channel:"2",accountNumber:general,conflict:true}]),{kind:"unavailable"});
});
