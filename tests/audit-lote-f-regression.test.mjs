import test from "node:test";
import assert from "node:assert/strict";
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
