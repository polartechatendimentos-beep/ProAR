import test from "node:test";import assert from "node:assert/strict";import {auditCatalogMargin} from "../lib/catalog-margin-audit.ts";
const base={cost:100,costTaxPercent:10,costMarginPercent:20,costCardFeePercent:5,costExpensePercent:5};
test("audit detects missing costs, missing pricing data, and confirmed direct-cost deficits",()=>{
 assert.equal(auditCatalogMargin({cost:0,value:150}).state,"missing-cost");
 assert.equal(auditCatalogMargin({cost:100,value:0}).state,"missing-price");
 assert.equal(auditCatalogMargin({cost:100,value:80}).state,"below-cost");
 assert.equal(auditCatalogMargin({cost:100,value:150}).state,"review");
 assert.equal(auditCatalogMargin({cost:100,value:150}).estimatedMargin,null);
});
test("audit compares current registered prices to break-even and configured target",()=>{
 assert.equal(auditCatalogMargin({...base,value:110}).state,"below-cost");
 assert.equal(auditCatalogMargin({...base,value:140}).state,"below-target");
 const healthy=auditCatalogMargin({...base,value:166.67});assert.equal(healthy.state,"healthy");assert.equal(healthy.suggested,166.67);
 assert.equal(auditCatalogMargin({...base,value:170,costLines:[{id:"x",label:"Antigo",quantity:1,unitCost:90,category:"material"}]}).state,"review");
});
