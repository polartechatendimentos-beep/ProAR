import {createHash} from "node:crypto";
import {validatePdvProposal,PdvDraftValidationError} from "./pdv-offline.ts";
import {summarizePdvPayments} from "./pdv-payments.ts";
import {pixCents} from "./automation-btg-pix.ts";
import type {ErpState} from "./operational-ledger.ts";
const rows=(v:unknown)=>Array.isArray(v)?v:[];
export function validateBtgPdvTest(state:ErpState,company:string,raw:unknown,canOverride:boolean){
 if(state._companyId!==company||!raw||typeof raw!=="object"||Array.isArray(raw))throw new PdvDraftValidationError("Empresa ou carrinho inválido.");
 const p=raw as Record<string,unknown>;
 // Only a single full-value PIX intent is supported; no other tender is used.
 const sale=validatePdvProposal(p,rows(state.customers),rows(state.moduleRecords?.Produtos),rows(state.moduleRecords?.Serviços),rows(state.moduleRecords?.["Unidades e setores"]),canOverride);
 const amountCents=pixCents(sale.value);
 const summary=summarizePdvPayments(p.plannedPayments,sale.value);
 if(!amountCents||sale.paymentMethod!=="PIX"||!summary.complete||summary.net.length!==1||summary.net[0].method!=="PIX"||pixCents(summary.net[0].amount)!==amountCents||summary.change!==0)throw new PdvDraftValidationError("A homologação exige Pix integral, sem troco ou outros meios de pagamento.");
 // No customer, product description or proposal is transmitted to the bank or persisted.
 const hash=createHash("sha256").update(JSON.stringify({company,items:sale.purchaseItems,customerId:sale.customerId??"",structureId:sale.structureId??"",priceTable:sale.priceTable,value:sale.value,discount:sale.discount})).digest("hex");
 return {amountCents,hash};
}
