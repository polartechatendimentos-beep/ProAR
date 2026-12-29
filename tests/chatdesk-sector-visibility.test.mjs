import test from "node:test";
import assert from "node:assert/strict";
import {visibleChatSectors,canReadChat,chatSectors} from "../lib/chatdesk-local.ts";
test("sector filters are drawn from the same authorized read scope as conversations",()=>{
 const operator={admin:false,sectors:["Geral","PMOC"],writeSectors:["Geral"],canWrite:true};
 assert.deepEqual(visibleChatSectors(operator),["Geral","PMOC"]);
 for(const sector of chatSectors)assert.equal(visibleChatSectors(operator).includes(sector),canReadChat(operator,{sector}));
 assert.deepEqual(visibleChatSectors({...operator,admin:true}),[...chatSectors]);
 assert.deepEqual(visibleChatSectors({...operator,sectors:[]}),[]);
});
