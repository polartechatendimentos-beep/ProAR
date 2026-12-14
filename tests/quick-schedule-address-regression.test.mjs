import assert from "node:assert/strict";
import {parseQuickSchedule} from "../lib/quick-schedule-local.ts";

const now=new Date("2026-12-14T12:00:00Z");
const copied=parseQuickSchedule("Cliente: João Exemplo - 17 90000-0000\nR. das Flores, 1945 - Lot. PrimaveraMirassol - SP, 15137-148 - verificar ar condicionado que esta com vazamento - hoje as 14:00",now).fields;
assert.equal(copied.client.name,"João Exemplo");
assert.equal(copied.address.street,"Rua das Flores");
assert.equal(copied.address.number,"1945");
assert.equal(copied.address.neighborhood,"Loteamento Primavera");
assert.equal(copied.address.city,"Mirassol");
assert.equal(copied.address.state,"SP");
assert.equal(copied.address.zipCode,"15137-148");
assert.equal(copied.client.phone,"17 90000-0000");
assert.equal(copied.appointment.service,"Manutenção corretiva");
assert.match(copied.appointment.notes,/vazamento/);
assert.equal(copied.appointment.time,"14:00");

const labeled=parseQuickSchedule("João Exemplo, higienização, Rua das Flores, nº 429 • Bairro. Vale do Sol • Cidade/UF. Mirassol • hoje às 16:00",now).fields;
assert.equal(labeled.address.street,"Rua das Flores");
assert.equal(labeled.address.number,"429");
assert.equal(labeled.address.neighborhood,"Vale do Sol");
assert.equal(labeled.address.city,"Mirassol");
assert.equal(labeled.appointment.service,"Higienização");

const incomplete=parseQuickSchedule("João Exemplo, R. das Flores, hoje às 16:00",now).fields;
assert.equal(incomplete.address.number,null);
assert.equal(incomplete.client.phone,null);
console.log("Agendamento rápido: endereço abreviado, CEP, telefone e dados ausentes verificados.");
