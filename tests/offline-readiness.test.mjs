import assert from "node:assert/strict";
import test from "node:test";
import {desktopOfflineDeadline,offlineDeadlineText,offlineReadiness} from "../lib/offline-readiness.ts";

const user={username:"técnico",companyId:"company-A",role:"Técnico",permissions:["os.editar","os.visualizar"]};
const storage=(value)=>({getItem:key=>key==="proar-offline-session"?JSON.stringify(value):null});

test("a prontidão exige interface, cópia de dados e autorização local ainda válida",()=>{
 assert.equal(offlineReadiness("ready",5000,true,2000),"preparado");
 assert.equal(offlineReadiness("ready",5000,true,5000),"expirado");
 assert.equal(offlineReadiness("ready",null,true,2000),"parcial");
 assert.equal(offlineReadiness("ready",5000,false,2000),"parcial");
 assert.equal(offlineReadiness("unavailable",5000,true,2000),"parcial");
 assert.equal(offlineReadiness("unavailable",null,false,2000),"não preparado");
});

test("a validade é lida do mesmo usuário, empresa e perfil, sem alterar o prazo",()=>{
 assert.equal(desktopOfflineDeadline(storage({user,expiresAt:12345}),"company-A",user),12345);
 assert.equal(desktopOfflineDeadline(storage({user,expiresAt:12345}),"company-B",user),null);
 assert.equal(desktopOfflineDeadline(storage({user,expiresAt:12345}),"company-A",{...user,username:"outro"}),null);
 assert.equal(desktopOfflineDeadline(storage({user,expiresAt:12345}),"company-A",{...user,permissions:["os.visualizar"]}),null);
 assert.equal(desktopOfflineDeadline(storage({user,expiresAt:1e100}),"company-A",user),null);
 assert.equal(desktopOfflineDeadline(storage({user:{...user,trialExpiresAt:"2026-12-04T01:30:00Z"},expiresAt:Date.parse("2026-12-05T01:30:00Z")}),"company-A",user),Date.parse("2026-12-04T01:30:00Z"));
 assert.match(offlineDeadlineText(Date.parse("2026-12-04T00:30:00Z")),/21:30/);
});
