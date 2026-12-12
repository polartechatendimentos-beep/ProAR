import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {tenderSearchMatches,pncpProposalQuery,withinTenderWindow} from "../lib/procurement/search-relevance.ts";
import {municipalityDistances,municipalityNameDistances} from "../lib/municipality-distances.ts";
test("Monte Aprazível: objeto HVAC, prazo futuro e município da região",()=>{
 const object="Serviços de instalação, desinstalação, manutenção preventiva e corretiva, higienização e recarga de gás refrigerante em aparelhos de ares condicionados e climatizadores";
 const id="53221701000117-1-000095/2026";
 const searchable=object+" Município de Monte Aprazível "+id;
 assert.equal(tenderSearchMatches(object,searchable),true);
 assert.equal(tenderSearchMatches(object,searchable,"Monte Aprazível"),true);
 assert.equal(tenderSearchMatches(object,searchable,id),true);
 assert.equal(tenderSearchMatches("Manutenção de ares condicionados","Manutenção de ares condicionados"),true);
 assert.equal(municipalityDistances["3531407"],21);
 assert.equal(municipalityNameDistances["monte aprazivel|SP"],21);
 assert.equal(withinTenderWindow("2026-12-18T08:59:00","2026-12-02T09:00:00",Date.parse("2026-12-11T00:00:00-03:00"),Date.parse("2027-12-12T00:00:00-03:00")),true);
 const query=pncpProposalQuery("20271212","SP",6,1,"3531407");
 assert.equal(query.get("codigoMunicipioIbge"),"3531407");
 assert.equal(query.get("codigoModalidadeContratacao"),"6");
});
test("regional scan prioritizes the missing municipality and supports exact control lookup",async()=>{
 const source=await readFile(new URL("../app/api/licitacoes/route.ts",import.meta.url),"utf8");
 assert.match(source,/"monte aprazivel":\s*\{\s*ibge:\s*"3531407"/);
 assert.match(source,/const regionalCities=municipality\?\[municipality\]:\[CITY_CODES\["monte aprazivel"\]/);
 assert.match(source,/lookupExact\(\),/);
 assert.match(source,/exactResult\?\.items/);
});
