import test from "node:test";
import assert from "node:assert/strict";
import {commercialPaymentQuotes,validateCommercialPaymentPolicies,commercialPaymentLabel} from "../lib/proar-commercial-payment-policy.ts";
import {validateChatCompanyProfile,defaultChatCompanyProfile} from "../lib/chatdesk-company-profile.ts";
const card={table:"Padrão",method:"Cartão de crédito",installments:10,adjustmentBps:1200,enabled:true};
const pix={table:"Padrão",method:"PIX",installments:1,adjustmentBps:0,enabled:true};
test("payment options only use configured active plans for the exact table",()=>{
 assert.deepEqual(commercialPaymentQuotes(660000,"Padrão",undefined),[]);
 assert.deepEqual(commercialPaymentQuotes(660000,"Obras",[card,pix]),[]);
 assert.deepEqual(commercialPaymentQuotes(660000,"Padrão",[{...card,enabled:false}]),[]);
 const [credit,cash]=commercialPaymentQuotes(660000,"Padrão",[card,pix]);
 assert.equal(credit.totalCents,739200);assert.deepEqual(credit.parts,Array(10).fill(73920));assert.equal(cash.totalCents,660000);
 assert.match(commercialPaymentLabel(credit),/10×/);assert.doesNotMatch(commercialPaymentLabel(credit),/12%/);
});
test("rounding never loses cents and rejects invalid installment or adjustment",()=>{
 const [p]=commercialPaymentQuotes(10001,"Padrão",[{...card,installments:3,adjustmentBps:0}]);
 assert.deepEqual(p.parts,[3334,3334,3333]);assert.equal(p.parts.reduce((a,b)=>a+b,0),p.totalCents);
 for(const row of [{...card,installments:0},{...card,adjustmentBps:-1},{...card,installments:25},{...pix,installments:2},{...card,enabled:"true"},{...card,table:"Inexistente"}])assert.throws(()=>validateCommercialPaymentPolicies([row]));
 assert.throws(()=>validateCommercialPaymentPolicies([card,card]));
});
test("profile explicitly persists plans and leaves default unset",()=>{
 assert.equal(validateChatCompanyProfile(defaultChatCompanyProfile()).commercialPaymentPolicies,undefined);
 assert.deepEqual(validateChatCompanyProfile({...defaultChatCompanyProfile(),commercialPaymentPolicies:[card]}).commercialPaymentPolicies,[card]);
 assert.deepEqual(validateChatCompanyProfile({...defaultChatCompanyProfile(),commercialPaymentPolicies:[]}).commercialPaymentPolicies,[]);
});
