import test from "node:test";
import assert from "node:assert/strict";
import { formatCnpjInput, formatBrazilPhone, formatBrazilDocument, formatErpQuantity, formatErpDate, erpDateKey, auditDisplayText, auditReferenceMap, auditRecordLabel, auditFieldValue } from "../lib/erp-presentation.ts";
import { moduleFromSearch,moduleNavigationUrl } from "../lib/module-navigation.ts";

test("CNPJ mask is progressive and idempotent without changing canonical identification",()=>{
 assert.equal(formatCnpjInput("45823828000188"),"45.823.828/0001-88");
 assert.equal(formatCnpjInput("45.823.828/0001-88"),"45.823.828/0001-88");
 assert.equal(formatCnpjInput("45823"),"45.823");
 assert.equal(formatCnpjInput(""),"");
 assert.equal(formatCnpjInput("4582382800018899"),"45.823.828/0001-88");
});
test("Brazilian phone presentation keeps national and international prefixes without inventing numbers",()=>{
 assert.equal(formatBrazilPhone("1721222806"),"(17) 2122-2806");
 assert.equal(formatBrazilPhone("+5517992346466"),"+55 (17) 99234-6466");
 assert.equal(formatBrazilPhone("17992346466"),"(17) 99234-6466");
 assert.equal(formatBrazilPhone("+12025550123"),"+12025550123");
 assert.equal(formatBrazilPhone("17"),"17");
});
test("Audit references use exact visible names and conceal unresolved technical UUIDs throughout details",()=>{
 const customerId="CLI-OS-8a272f4a-e121-4d20-af42-f31bb58714bb";
 const unknownId="e035f924-7758-4c3b-a21a-337a60784493";
 const orders=[{id:"OS-15568",client:"CLIENTE"}];
 const references=auditReferenceMap([{id:customerId,name:"CLIENTE FICTÍCIO"}],orders);
 assert.equal(auditRecordLabel(customerId,references),"CLIENTE FICTÍCIO");
 assert.equal(auditRecordLabel("OS-15568",references),"OS-15568");
 assert.equal(auditDisplayText("Alteração em "+customerId+" e "+unknownId,references),"Alteração em CLIENTE FICTÍCIO e Registro vinculado");
 assert.equal(auditFieldValue(unknownId,"customerId",references),"Registro vinculado");
 assert.equal(auditFieldValue("2026-12-28","date",references),"28/12/2026");
 assert.equal(auditFieldValue("1721222806","phone",references),"(17) 2122-2806");
 assert.equal(auditFieldValue("45823828000188","doc",references),"45.823.828/0001-88");
 assert.equal(orders[0].id,"OS-15568");
});
test("Licitações accepts the intuitive alias while legacy route and navigation remain compatible",()=>{
 assert.equal(moduleFromSearch("?tab=licitacoes"),"Licitações");
 assert.equal(moduleFromSearch("?tab=contratos"),"Licitações");
 assert.equal(moduleNavigationUrl("https://polartech.proar.online/","Licitações"),"/?tab=contratos");
});

test("document and numeric presentation preserves original identities, zero and incomplete data",()=>{
 assert.equal(formatBrazilDocument("12345678900"),"123.456.789-00");
 assert.equal(formatBrazilDocument("45823828000188"),"45.823.828/0001-88");
 assert.equal(formatBrazilDocument("12.ABC.345/01DE-22"),"12.ABC.345/01DE-22");
 assert.equal(formatBrazilDocument("123456789012345"),"123456789012345");
 assert.equal(formatBrazilDocument("1234"),"1234");
 assert.equal(formatErpQuantity(23.7),"23,7");
 assert.equal(formatErpQuantity(0),"0");
 assert.equal(formatErpQuantity(undefined),"—");
 assert.equal(formatErpQuantity(Infinity),"—");
 assert.equal(formatErpQuantity(1.234567),"1,234567");
 assert.equal(formatErpDate("2027-01-05"),"05/01/2027");
 assert.equal(formatErpDate("05/01/2027"),"05/01/2027");
 assert.equal(formatErpDate("31/02/2027"),"—");
 assert.equal(erpDateKey("2027-01-05T01:00:00Z"),"2027-01-04");
 assert.equal(erpDateKey("2027-01-05"),"2027-01-05");
 assert.equal(erpDateKey("05/01/2027"),"2027-01-05");
 assert.equal(auditFieldValue("e035f924-7758-4c3b-a21a-337a60784493","doc",new Map()),"Registro vinculado");
});
