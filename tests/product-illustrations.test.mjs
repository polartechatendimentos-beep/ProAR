import test from "node:test";
import assert from "node:assert/strict";
import {inferProductIllustration,productIllustration} from "../lib/product-illustrations.ts";

test("illustration follows the most specific product information and falls back safely",()=>{
  assert.equal(inferProductIllustration({name:"Tubo de cobre 1/4",category:"Infraestrutura"}),"tubulacao");
  assert.equal(inferProductIllustration({name:"Isolamento elastomérico para tubo de cobre"}),"isolamento");
  assert.equal(inferProductIllustration({name:"Placa para Elgin",description:"Ar-condicionado Split Inverter"}),"eletrico");
  assert.equal(inferProductIllustration({name:"Item P-1",description:"Mangueira corrugada de dreno"}),"dreno");
  assert.equal(inferProductIllustration({name:"Gás R-410A para split"}),"fluido");
  assert.equal(inferProductIllustration({name:"Ar-condicionado Split Inverter R32"}),"equipamento");
  assert.equal(inferProductIllustration({name:"Tubo de PVC"}),"generico");
  assert.equal(inferProductIllustration({name:"Ar-condicionado 12.000 BTU",description:"Acompanha tubo"}),"equipamento");
  assert.equal(inferProductIllustration({name:"Item de balcão",description:"Referência 0001"}),"generico");
});

test("illustration is a local fixed asset and never embeds description or alters the original photo",()=>{
  const record={description:'<script>alert(1)</script> tubo cobre',catalogImage:"data:image/webp;base64,photo"};
  const asset=productIllustration(record);
  const svg=decodeURIComponent(asset.url.split(",").slice(1).join(","));
  assert.equal(asset.key,"tubulacao");
  assert.match(svg,/^<svg /);
  assert.doesNotMatch(svg,/<script|photo|alert/i);
  assert.equal(record.catalogImage,"data:image/webp;base64,photo");
  assert.notEqual(asset.url,productIllustration({name:"Placa elétrica"}).url);
});

test("PDV screenshot examples and service categories use the same local imagery as the registration",()=>{
  const cases=[
    [{kind:"Produto",name:"Rede frigorígena metro 1/4 e 3/8"},"tubulacao"],
    [{kind:"Produto",name:"CANO COBRE PANC 1/32F 09,52 3/8"},"tubulacao"],
    [{kind:"Produto",name:"TUBO BLIND BRANCO INVERTER 1/4 X 10MM SC 300"},"isolamento"],
    [{kind:"Serviço",name:"HIGIENIZAÇÃO COM BOLSA COLETORA – CASSETE 60.000 BTUS"},"higienizacao"],
    [{kind:"Serviço",name:"Desinstalação de split"},"remocao"],
    [{kind:"Serviço",name:"Instalação de split"},"instalacao"],
    [{kind:"Serviço",name:"PMOC",description:"Inclui limpeza e revisão"},"pmoc"],
    [{kind:"Serviço",name:"Serviço avulso",description:"Manutenção corretiva"},"manutencao"],
    [{kind:"Serviço",name:"Serviço avulso"},"manutencao"],
  ];
  for(const [record,key] of cases){
    assert.equal(inferProductIllustration(record),key,record.name);
    assert.match(productIllustration(record).url,/^data:image\/svg\+xml/);
  }
  assert.equal(new Set(cases.map(([,key])=>key)).size,new Set(cases.map(([record])=>productIllustration(record).url)).size);
});
