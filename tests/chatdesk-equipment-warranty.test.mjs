import test from "node:test";import assert from "node:assert/strict";
import {equipmentWarranty} from "../lib/chatdesk-equipment-warranty.ts";
import {chatCustomerContext} from "../lib/chatdesk-actions.ts";
test("nominal warranty clamps the end of month and does not use review dates",()=>{
 assert.deepEqual(equipmentWarranty({warrantyMonths:1,installationDate:"2024-01-31",nextMaintenanceDate:"2024-06-01"},"2024-02-29"),{months:1,installationDate:"2024-01-31",nextMaintenanceDate:"2024-06-01",estimatedUntil:"2024-02-29",state:"within"});
 assert.equal(equipmentWarranty({warrantyMonths:1,installationDate:"2024-01-31"},"2024-03-01").state,"expired");
 assert.equal(equipmentWarranty({warrantyMonths:6,installationDate:"2024-02-30"},"2024-03-01").state,"pending-date");
 assert.equal(equipmentWarranty({nextMaintenanceDate:"2024-06-01"},"2024-03-01").state,"not-recorded");
 assert.equal(equipmentWarranty({warrantyMonths:6,installationDate:"2027-01-01"},"2026-12-24").state,"future");
});
test("customer context only projects warranty for equipment belonging to the unique matched customer",()=>{
 const state={customers:[{id:"A",name:"Ana",phone:"17999999999"},{id:"B",name:"Bia",phone:"17988888888"}],serviceOrders:[],moduleRecords:{Equipamentos:[{id:"EA",customerId:"A",warrantyMonths:12,installationDate:"2026-01-31"},{id:"EB",customerId:"B",warrantyMonths:3,installationDate:"2026-01-31"}]}};
 const ctx=chatCustomerContext(state,"17999999999",{},new Date("2026-12-24T12:00:00Z"));
 assert.equal(ctx.equipment.length,1);assert.equal(ctx.equipment[0].id,"EA");assert.equal(ctx.equipment[0].warranty.estimatedUntil,"2027-01-31");
 const ambiguous=chatCustomerContext({...state,customers:[...state.customers,{id:"C",name:"Carla",phone:"17999999999"}]},"17999999999");
 assert.equal(ambiguous.ambiguous,true);assert.equal(ambiguous.equipment.length,0);
});
