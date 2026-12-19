import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {entryMatchesRevision,relatedKnowledge,searchTrainingEntries} from "../lib/ai-knowledge-revision.ts";

test("revisão explícita protege a edição e exclusão, inclusive de cadastro legado",()=>{
 assert.equal(entryMatchesRevision({},0),true);
 assert.equal(entryMatchesRevision({revision:3},3),true);
 for(const value of [undefined,null,"3",2,-1,3.2,Infinity])assert.equal(entryMatchesRevision({revision:3},value),false);
});

test("categoria sozinha não torna o exemplo relevante; só palavras da pergunta trazem dados à conversa",()=>{
 const entries=[{topic:"Atendimento",question:"Cobrança",answer:"Envio de fatura"},
  {topic:"Técnicos",question:"Higienização do filtro",answer:"Consultar manual"},
  {topic:"Atendimento",question:"Filtro: confira",answer:"Consultar manual"}];
 assert.deepEqual(relatedKnowledge(entries,"","Atendimento"),[]);
 assert.deepEqual(relatedKnowledge(entries,"Qual é?","Atendimento"),[]);
 assert.deepEqual(relatedKnowledge(entries,"Como limpar o filtro?","Técnicos"),[entries[1]]);
 assert.deepEqual(searchTrainingEntries(entries,"tecnicos higienizacao"),[entries[1]]);
});

test("entradas de gravação usam revisão da base e o formulário inclui a revisão do exemplo",async()=>{
 const paths=["../app/api/ai-knowledge/route.ts","../app/api/ai-knowledge/bulk/route.ts","../app/api/ai-knowledge/suggestions/route.ts","../lib/ai-knowledge.ts","../components/ChatGPTAssistant.tsx"];
 const [route,bulk,suggestions,store,ui]=await Promise.all(paths.map(path=>readFile(new URL(path,import.meta.url),"utf8")));
 for(const source of [route,bulk,suggestions])assert.match(source,/writeAiKnowledge\(snapshot,/);
 assert.match(suggestions,/writeAiKnowledgeSuggestions\(queue,/);
 assert.match(store,/commitJsonState\(databaseFetch,current.db.url/);
 assert.match(store,/previous\.companyId!==company/);
 assert.match(route,/entryMatchesRevision\(existing,body.expectedRevision\)/);
 assert.match(ui,/expectedRevision:editingTrainingId\?editingRevision/);
 assert.match(ui,/&revision=\$\{revision\?\?0\}/);
});
