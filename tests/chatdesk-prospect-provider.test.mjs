import assert from "node:assert/strict";
import { prospectProviderUrl, prospectContact, prospectUserAgent, cityNamePattern, buildCityQuery, parseCityCenter, cachedProspect, storeProspect, prospectCacheMs } from "../lib/chatdesk-prospect-provider.ts";

// Servidores públicos cuja política não permite uso comercial continuam bloqueados.
for(const url of ["https://overpass-api.de/api/interpreter","https://lz4.overpass-api.de/api/interpreter","https://nominatim.openstreetmap.org/search","https://overpass.kumi.systems/api/interpreter","https://overpass.openstreetmap.fr/api/interpreter","http://overpass.private.coffee/api/interpreter","https://u:p@overpass.private.coffee/api/interpreter","não é url"])
  assert.equal(prospectProviderUrl(url),null,url);
assert.equal(prospectProviderUrl(undefined),null);
assert.equal(prospectProviderUrl("https://overpass.private.coffee/api/interpreter")?.hostname,"overpass.private.coffee");

// Contato de identificação: e-mail ou https, sem espaços nem caracteres que quebrem o cabeçalho.
assert.equal(prospectContact("contato@empresa.com.br"),"contato@empresa.com.br");
assert.equal(prospectContact("https://polartech.proar.online"),"https://polartech.proar.online/");
for(const bad of ["","   ","http://site.com","contato@empresa","a b@c.com","x\"@y.com",undefined]) assert.equal(prospectContact(bad),null,String(bad));
assert.equal(prospectUserAgent("contato@empresa.com.br"),"ProAR-Prospect/1.1 (+contato@empresa.com.br)");

// Nome do município com ou sem acento.
const pattern=cityNamePattern("Sao Jose do Rio Preto");
const regex=new RegExp(pattern.replace(/\\\\/g,"\\"));
assert.ok(regex.test("São José do Rio Preto"));
assert.ok(regex.test("Sao Jose do Rio Preto"));
assert.ok(!regex.test("São José do Rio Preto Novo"));
assert.ok(new RegExp(cityNamePattern("Mirassol")).test("Mirassol"));
assert.equal(cityNamePattern("Mira$sol"),null);
assert.equal(cityNamePattern(""),null);

const cityQuery=buildCityQuery("Mirassol","SP");
assert.match(cityQuery,/area\["ISO3166-2"="BR-SP"\]\["admin_level"="4"\]/);
assert.match(cityQuery,/relation\["boundary"="administrative"\]\["admin_level"="8"\]\["name"~"\^/);
assert.equal(buildCityQuery("Mirassol","sp"),null);
assert.equal(buildCityQuery("Mira\"sol","SP"),null);

// Só aceita um município com o mesmo nome e coordenadas válidas.
const mirassol={type:"relation",id:1,center:{lat:-20.82,lon:-49.52},tags:{name:"Mirassol"}};
assert.deepEqual(parseCityCenter([mirassol],"mirassol"),{lat:-20.82,lon:-49.52});
assert.equal(parseCityCenter([{...mirassol,tags:{name:"Mirassolândia"}}],"Mirassol"),null);
assert.equal(parseCityCenter([mirassol,{...mirassol,id:2}],"Mirassol"),null);
assert.equal(parseCityCenter([{...mirassol,center:{lat:99,lon:0}}],"Mirassol"),null);
assert.equal(parseCityCenter([],"Mirassol"),null);

// Cache em memória expira.
storeProspect("teste",{ok:1},1000);
assert.deepEqual(cachedProspect("teste",1000+prospectCacheMs),{ok:1});
assert.equal(cachedProspect("teste",1001+prospectCacheMs),undefined);
assert.equal(cachedProspect("inexistente",0),undefined);
console.log("Radar de prospecção: provedores autorizados, contato, município e cache conferidos.");
