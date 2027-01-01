import {test} from "node:test";
import assert from "node:assert/strict";
import {orderListValue} from "../lib/order-list-value.ts";
test("listagem distingue valor registrado, confirmado e fiscal sem presumir pagamento ou preço de catálogo",()=>{
 assert.deepEqual(orderListValue({total:700}),{amount:700,label:"Registrado na OS",kind:"registered"});
 assert.equal(orderListValue({total:700,fieldBilling:{mode:"confirmed",amount:700}}).kind,"confirmed");
 assert.equal(orderListValue({nfseValue:350,nfseStatus:"Autorizada"}).amount,350);
 assert.equal(orderListValue({nfseValue:350,nfseStatus:"Processando"}).amount,null);
 assert.equal(orderListValue({total:0,catalogItems:[{unitValue:700}]}).kind,"missing");
 assert.equal(orderListValue({total:700,nfseValue:350}).kind,"review");
 assert.equal(orderListValue({total:700,fieldBilling:{mode:"review"}}).amount,null);
 assert.equal(orderListValue({total:700,fieldBilling:{mode:"confirmed",amount:1}}).kind,"review");
 assert.equal(orderListValue({noCharge:true}).kind,"no-charge");assert.equal(orderListValue({noCharge:true,total:700}).kind,"review");
 assert.equal(orderListValue({total:700,certameId:"C"}).kind,"contract");
 assert.equal(orderListValue({total:"700"}).amount,null);
});
