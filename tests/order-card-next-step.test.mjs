import assert from "node:assert/strict";
import test from "node:test";
import {orderCardNextStep} from "../lib/order-card-next-step.ts";
test("cartão mostra só a próxima pendência verificável sem deduzir assinatura",()=>{
 const base={status:"Agendada",tech:"Técnico A",date:"2026-11-30",time:"10:00"};
 assert.equal(orderCardNextStep(base),null);
 assert.equal(orderCardNextStep({...base,status:"Aguardando peça",tech:""}),"Acompanhar peça ou material");
 assert.equal(orderCardNextStep({...base,status:"Pendente de assinatura"}),"Coletar assinatura");
 assert.equal(orderCardNextStep({...base,tech:"A definir"}),"Definir técnico");
 assert.equal(orderCardNextStep({...base,time:"A definir"}),"Definir data ou horário");
 assert.equal(orderCardNextStep({...base,tech:"",status:"Concluída"}),null);
});
