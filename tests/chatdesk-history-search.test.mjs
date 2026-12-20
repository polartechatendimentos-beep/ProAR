import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import test from "node:test";
import vm from "node:vm";
import {canReadChat, chatQueueSummary} from "../lib/chatdesk-local.ts";
import * as search from "../lib/chatdesk-text-search.ts";

test("busca até a página com a mensagem antiga e retoma após quatro páginas sem resultados", async () => {
  const source = await readFile(new URL("../lib/chatdesk-store.ts", import.meta.url), "utf8");
  const offsets = [];
  const rows = Array.from({length: 107}, (_, index) => ({payload: {
    companyId: index === 1 ? "B" : "A",
    sector: index === 0 ? "Financeiro" : "Técnico",
    phone: String(5517000000000 + index), name: "Contato", requests: [],
    messages: [
      {id:"antiga",direction:index === 2 ? "note" : "in",text:[0,1,2,27].includes(index) ? "serpentina" : index === 104 ? "condensador" : "bom dia",at:"2026-12-01T12:00:00Z"},
      {id:"nova",direction:"out",text:"OK",at:"2026-12-02T12:00:00Z"},
    ],
  }}));
  rows[3] = {payload:null};
  rows[4].payload.phone = 5517111111111;
  rows[4].payload.messages[0].text = "serpentina";
  rows[104].payload.messages[0].text = "Revisão\r\n   final do condensador";
  const sandbox = {...search, canReadChat, chatQueueSummary, createHash,
    resolveTenantDb: async () => ({url:"https://fixture.invalid",key:"local"}),
    tenantHeaders: () => ({}),
    databaseFetch: async url => {
      const params = new URL(url).searchParams;
      const offset = Number(params.get("offset"));
      offsets.push(offset);
      return Response.json(rows.slice(offset,offset+Number(params.get("limit"))));
    },
  };
  vm.runInNewContext(stripTypeScriptTypes(source.replace(/^import .*$/gm,"").replace(/^export /gm,"")),sandbox);
  const find = (query, offset=0) => sandbox.searchVisibleChats("A",{admin:false,sectors:["Técnico"]},offset,query,search.emptyMessageFilters);
  const hit = await find("serpentina");
  assert.deepEqual(offsets,[0,25]);
  assert.deepEqual(Array.from(hit.items, item=>item.phone),[rows[27].payload.phone]);
  assert.equal(hit.items[0].messages[0].id,"antiga");
  offsets.length=0;
  const page = await find("revisao final");
  assert.deepEqual(offsets,[0,25,50,75]);
  assert.equal(page.items.length,0);
  assert.equal(page.hasMore,true);
  const last = await find("revisao final",page.nextOffset);
  assert.equal(offsets.at(-1),100);
  assert.equal(last.hasMore,false);
  assert.equal(last.items[0].phone,rows[104].payload.phone);
});

test("fila e histórico usam apenas mensagens de conversa para prévias e filtros", () => {
  const pdf={id:"pdf",direction:"in",text:"Confira a visita",at:"2026-12-01T12:00:00Z",mediaKind:"documento",mediaFileName:"Revisão.pdf"};
  const rows=[pdf,{...pdf,id:"nota",direction:"note",text:"Uso interno"},{...pdf,id:"evento",direction:"event",text:"Transferência"}];
  for(const query of ["visita","revisao.pdf"]) assert.equal(search.queueMessageMatch(rows,query,search.emptyMessageFilters,false)?.id,"pdf");
  for(const query of ["interno","transferencia"]) assert.equal(search.queueMessageMatch(rows,query,search.emptyMessageFilters,false),undefined);
  const filters={...search.emptyMessageFilters,media:"documento"};
  assert.equal(search.queueMessageMatch(rows,"Cliente",filters,true)?.id,"pdf");
  assert.equal(search.queueMessageMatch(rows,"Cliente",{...filters,media:"foto"},true),undefined);
});
