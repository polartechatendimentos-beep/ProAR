import test from "node:test";
import assert from "node:assert/strict";
import { collectionCadence, whatsappNumber } from "../lib/collection-cadence.ts";
const customers = [{ id:"C1", name:"MARIA ROSA", phone:"(17) 99123-4567" }, { id:"C2", name:"Sem Fone" }];
const title = (extra) => ({ id:"T", client:"MARIA ROSA", customerId:"C1", transactionType:"Receber", status:"Em aberto", value:300, settledValue:0, ...extra });

test("cada título cai na etapa do dia e ganha mensagem e link de WhatsApp", () => {
  const rows = collectionCadence([
    title({ id:"A", dueDate:"2026-12-16" }),
    title({ id:"B", dueDate:"2026-12-14" }),
    title({ id:"C", dueDate:"2026-12-10", settledValue:100 }),
    title({ id:"D", dueDate:"2026-11-30" }),
    title({ id:"E", dueDate:"2026-11-01" }),
  ], customers, "2026-12-14", "PolarTech");
  assert.deepEqual(rows.map(row => [row.titleId, row.stage]), [["E","Atraso D+30"],["D","Atraso D+10"],["C","Atraso D+3"],["B","Vence hoje"],["A","Lembrete D-3"]]);
  const c = rows.find(row => row.titleId === "C");
  assert.equal(c.openValue, 200);
  assert.match(c.message, /^Olá, Maria! Aqui é da PolarTech\./);
  assert.match(c.message, /R\$\s?200,00/);
  assert.ok(c.whatsappUrl.startsWith("https://wa.me/5517991234567?text="));
});

test("ignora contas a pagar, quitadas, canceladas e fora da régua", () => {
  const rows = collectionCadence([
    title({ id:"P", transactionType:"Pagar", dueDate:"2026-12-14" }),
    title({ id:"Q", status:"Recebida", dueDate:"2026-12-14" }),
    title({ id:"X", status:"Cancelada", dueDate:"2026-12-14" }),
    title({ id:"F", dueDate:"2026-12-30" }),
    title({ id:"Z", dueDate:"2026-12-14", settledValue:300 }),
  ], customers, "2026-12-14", "PolarTech");
  assert.equal(rows.length, 0);
});

test("cliente sem telefone aparece sem link", () => {
  const [row] = collectionCadence([title({ id:"S", client:"Sem Fone", customerId:"C2", dueDate:"2026-12-14" })], customers, "2026-12-14", "PolarTech");
  assert.equal(row.whatsappUrl, null);
  assert.equal(whatsappNumber("17 3333-4444"), "551733334444");
  assert.equal(whatsappNumber("123"), null);
});
