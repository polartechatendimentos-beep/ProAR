import test from "node:test";
import assert from "node:assert/strict";
import {incidentHistory,incidentHistoryCsv} from "../lib/incident-history.ts";

const resolved={id:"I1",description:"Vazamento no dreno",status:"resolved",reportedBy:"tecnico",reportedAt:"2026-12-10T12:00:00.000Z",resolvedBy:"supervisor",resolvedAt:"2026-12-10T18:00:00.000Z",resolution:"Dreno refeito e testado"};
const orders=[
 {id:"O1",status:"Concluída",client:"Clínica Sol",date:"2026-12-10",fieldIncidents:[resolved]},
 {id:"O2",status:"Concluída",client:"Clínica Sol",date:"2026-12-11",fieldIncidents:[{id:"I2",description:"Cliente sem energia",status:"open",reportedBy:"tecnico",reportedAt:"2026-12-11T12:00:00.000Z"}]},
 {id:"O3",status:"Em andamento",client:"Loja Mar",fieldIncidents:"corrompido"},
 {id:"O4",status:"Agendada",client:"Loja Mar",fieldIncidents:[{...resolved,id:"I4",resolvedBy:"tecnico"}]},
 {id:"O5",status:"Agendada",client:"Sem ocorrência"},
];

test("histórico reúne ocorrências de OS encerradas e sinaliza registros a conferir",()=>{
 const h=incidentHistory(orders);
 assert.equal(h.summary.total,3);assert.equal(h.summary.open,1);assert.equal(h.summary.openOnClosedOrders,1);
 assert.equal(h.rows[0].incidentId,"I2","abertas primeiro");
 assert.deepEqual(h.review.map(r=>r.orderId).sort(),["O3","O4"],"histórico inválido e autoresolução");
 assert.equal(h.rows.find(r=>r.incidentId==="I1").hoursToResolve,6);
 assert.deepEqual(h.recurrentClients,[{client:"Clínica Sol",count:2}]);
 assert.equal(h.persisted,false);
});

test("filtros por situação, período e texto sem acento",()=>{
 assert.equal(incidentHistory(orders,{status:"open"}).rows.length,1);
 assert.equal(incidentHistory(orders,{status:"resolved"}).rows.length,2);
 assert.equal(incidentHistory(orders,{from:"2026-12-11"}).rows.length,1);
 assert.equal(incidentHistory(orders,{query:"clinica"}).rows.length,2);
 assert.equal(incidentHistory(orders,{query:"energia"}).rows[0].orderId,"O2");
});

test("CSV protege contra fórmulas",()=>{
 const csv=incidentHistoryCsv([{...incidentHistory(orders).rows[0],description:"=HYPERLINK(\"x\")"}]);
 assert.match(csv,/"'=HYPERLINK\(""x""\)"/);
 assert.match(csv.split("\r\n")[0],/^"OS";/);
});
