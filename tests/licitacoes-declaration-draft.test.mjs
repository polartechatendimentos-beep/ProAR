import test from "node:test";
import assert from "node:assert/strict";
import {fillDeclaration,declarationReady} from "../lib/procurement/declaration-draft.ts";
const fields={RAZAO_SOCIAL:"Empresa Teste",CNPJ:"12345678000199",REPRESENTANTE:"Representante",PROCESSO:"PE 01/2026",ORGAO:"Prefeitura",LOCAL_DATA:"Mirassol, 12/12/2026"};
test("fills only known fields without creating a factual declaration",()=>{
 assert.equal(fillDeclaration("[[RAZAO_SOCIAL]] / [[CNPJ]] / [[FATO]]",fields),"Empresa Teste / 12345678000199 / [[FATO]]");
 assert.equal(fillDeclaration("[[REPRESENTANTE]]",{...fields,REPRESENTANTE:""}),"[[REPRESENTANTE]]");
 assert.equal(fillDeclaration("Alternativa A ou B",fields),"Alternativa A ou B");
});
test("draft requires source, identity, resolved fields and explicit human review",()=>{
 const base={title:"Modelo",text:"Texto conferido",source:"Anexo II p. 10",fields,confirmed:true};
 assert.equal(declarationReady(base),true);
 assert.equal(declarationReady({...base,confirmed:false}),false);
 assert.equal(declarationReady({...base,source:""}),false);
 assert.equal(declarationReady({...base,text:"[[FATO]]"}),false);
 assert.equal(declarationReady({...base,fields:{...fields,CNPJ:"123"}}),false);
});
