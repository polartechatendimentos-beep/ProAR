import {test} from "node:test";
import assert from "node:assert/strict";
import {confirmedInboxAccounts,secondaryInboxAccounts} from "../lib/whatsapp-inbox-navigation.ts";
const general={channel:"2",accountNumber:"551721222806",label:"Geral"};
const commercial={channel:"principal",accountNumber:"5517996736274",label:"Comercial"};
test("the default number is not duplicated in the direct sidebar; physical principal remains Commercial",()=>{
 const confirmed=confirmedInboxAccounts([commercial,general,{channel:"3"},{channel:"4",accountNumber:"5517999999999",conflict:true}]);
 assert.deepEqual(confirmed,[commercial,general]);
 assert.deepEqual(secondaryInboxAccounts(confirmed,general.accountNumber,"additional"),[commercial]);
 assert.deepEqual(secondaryInboxAccounts(confirmed,undefined,"principal"),[general]);
});
test("an ambiguous number or repeated channel is not a navigable confirmed account",()=>{
 assert.deepEqual(confirmedInboxAccounts([general,{...general,channel:"3"},commercial]),[commercial]);
 assert.deepEqual(confirmedInboxAccounts([general,{...commercial,channel:"2"}]),[]);
});
