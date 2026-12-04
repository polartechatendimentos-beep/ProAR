import assert from "node:assert/strict";
import test from "node:test";
import {PDV_CART_BACKUP_TTL,newPdvDraftId,pdvCartBackupPrefix,pdvDraftKey,purgeExpiredPdvCartBackups,readPdvCartBackups,removePdvCartBackup,writePdvCartBackup} from "../lib/pdv-offline.ts";

const buildStorage=()=>{
 const entries=new Map();
 return {get length(){return entries.size},key:n=>[...entries.keys()][n]??null,getItem:key=>entries.get(key)??null,setItem:(key,value)=>entries.set(key,value),removeItem:key=>entries.delete(key)};
};
const key=(company="EMPRESA",user="operador")=>pdvCartBackupPrefix(pdvDraftKey(company,user));
const base=1750000000000;
test("recovers item and quantity only, separately by company, operator and cart",()=>{
 const store=buildStorage(),a=newPdvDraftId(),b=newPdvDraftId();
 writePdvCartBackup(store,key(),a,[{id:"SERV-03",quantity:2.5,unitPrice:120,paymentStatus:"Pago",customerId:"NÃO RETER"}],"Varejo",base);
 writePdvCartBackup(store,key(),b,[{id:"PROD-01",quantity:3}],"Padrão",base+1);
 assert.deepEqual(readPdvCartBackups(store,key(),base+2),[
  {id:b,updatedAt:base+1,priceTable:"Padrão",lines:[{id:"PROD-01",quantity:3}]},
  {id:a,updatedAt:base,priceTable:"Varejo",lines:[{id:"SERV-03",quantity:2.5}]},
 ]);
 assert.deepEqual(readPdvCartBackups(store,key("OUTRA"),base+2),[]);
 assert.deepEqual(readPdvCartBackups(store,key(undefined,"outro"),base+2),[]);
 removePdvCartBackup(store,key(),a);
 assert.equal(readPdvCartBackups(store,key(),base+2)[0].id,b);
 assert.throws(()=>pdvCartBackupPrefix(pdvDraftKey("","")),/Escopo/);
});
test("expired snapshots and malformed entries never hide recent carts; purge never touches another scope",()=>{
 const store=buildStorage(),old=newPdvDraftId(),valid=newPdvDraftId(),broken=newPdvDraftId(),foreign=newPdvDraftId();
 writePdvCartBackup(store,key(),old,[{id:"PRO-1",quantity:1}],"Padrão",base);
 writePdvCartBackup(store,key(),valid,[{id:"PRO-2",quantity:1}],"Padrão",base+1);
 writePdvCartBackup(store,key("OUTRA"),foreign,[{id:"PRO-3",quantity:1}],"Padrão",base);
 store.setItem(key()+broken,"[corrompido");
 const now=base+PDV_CART_BACKUP_TTL;
 assert.deepEqual(readPdvCartBackups(store,key(),now).map(x=>x.id),[valid]);
 purgeExpiredPdvCartBackups(store,key(),now);
 assert.equal(store.getItem(key()+old),null);
 assert.ok(store.getItem(key("OUTRA")+foreign));
 assert.ok(store.getItem(key()+broken));
});
test("invalid cart lines cannot overwrite a previously valid backup",()=>{
 const store=buildStorage(),id=newPdvDraftId();
 writePdvCartBackup(store,key(),id,[{id:"PRO-1",quantity:1}],"Padrão",base);
 for(const qty of [0,-5,NaN,"12",1.12345]) assert.throws(()=>writePdvCartBackup(store,key(),id,[{id:"PRO-1",quantity:qty}],"Padrão",base+1),/Item inválido/);
 assert.equal(readPdvCartBackups(store,key(),base+1)[0].lines[0].quantity,1);
});
