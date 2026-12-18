import test from "node:test";
import assert from "node:assert/strict";
import {monthlyDre} from "../lib/monthly-dre.ts";
import {stockConsumption} from "../lib/predictive-stock-derivation.ts";

test("stock consumption only considers finite outflows in the closed observation window",()=>{
 const now=new Date("2026-12-16T12:00:00Z");
 const rows=[
  {productId:"p",quantity:-90,createdAt:"2026-12-10T12:00:00Z"},
  {productId:"p",quantity:-900,createdAt:"2026-12-17T12:00:00Z"},
  {productId:"p",quantity:-Infinity,createdAt:"2026-12-11T12:00:00Z"},
  {productId:"p",quantity:-30,createdAt:"invalid"},
  {productId:"p",quantity:-20,kind:"Transferência",createdAt:"2026-12-12T12:00:00Z"}
 ];
 assert.equal(stockConsumption(rows,now).get("p"),1);
 assert.equal(stockConsumption(rows,now,0).size,0);
 assert.equal(stockConsumption(rows,new Date("invalid")).size,0);
});

test("explicit receivable direction overrides legacy text while preserving fallback",()=>{
 const entry=(id,value)=>({id,value,paymentDate:"2026-12-05"});
 const r=monthlyDre([
  {transactionType:"Receber",category:"Reembolso de compra",settlementHistory:[entry("a",100)]},
  {transactionType:"Pagar",category:"Serviços",settlementHistory:[entry("b",20)]},
  {category:"Fornecedor",settlementHistory:[entry("c",30)]}
 ],new Date("2026-12-16T12:00:00Z"),1);
 assert.deepEqual(r.revenue,[100]);
 assert.deepEqual(r.expense,[50]);
 assert.deepEqual(r.result,[50]);
});
