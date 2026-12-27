import test from "node:test";
import assert from "node:assert/strict";
import {publicServiceProjection,matchesServiceProjection} from "../lib/proar-service-tracking-proof.ts";
const token="fixture_tracking_token_12345",company="fixture",order={id:"OS1",trackingToken:token,client:"Cliente",service:"Higienização",date:"2026-12-27",time:"08:00",status:"Concluída",npsEnabled:true,address:"secret address",clientSignature:"secret sign",total:100,timeline:[{id:"e1",createdAt:"2026-12-27T12:00Z",status:"Concluída",internalNote:"secret",customerNote:"Finalizado",customerVisible:true},{id:"e2",createdAt:"2026-12-27T12:00Z",status:"Interna",internalNote:"secret",customerVisible:false}]};
const state={_companyId:company,serviceOrders:[order]};
test("public tracking is an exact saved tenant projection, not client-submitted status or internal notes",()=>{
 const p=publicServiceProjection(state,company,"OS1",token);assert.ok(p);assert.equal(p.timeline.length,1);assert.equal(p.timeline[0].customerNote,"Finalizado");assert.doesNotMatch(JSON.stringify(p),/secret|clientSignature|total/);
 assert.equal(publicServiceProjection(state,"other","OS1",token),null);
 assert.equal(publicServiceProjection(state,company,"OS1","different_token_123456"),null);
 assert.equal(publicServiceProjection({...state,serviceOrders:[order,{...order,id:"OS2"}]},company,"OS1",token),null);
 assert.equal(matchesServiceProjection({...p,updatedAt:"now"},p),true);
 assert.equal(matchesServiceProjection({...p,status:"Agendada"},p),false);
 assert.equal(matchesServiceProjection({...p,timeline:[...p.timeline,{id:"injected"}]},p),false);
});
