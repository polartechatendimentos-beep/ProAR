import assert from "node:assert/strict";
import {validateDossierAdvice} from "../lib/automation-dossier-ai.ts";
const item={itemNo:0,interpretation:"Conferir alcance da cláusula.",reviewQuestion:"O requisito se aplica ao lote?"};
assert.deepEqual(validateDossierAdvice({items:[item]},1),[item]);
assert.throws(()=>validateDossierAdvice({items:[{...item,itemNo:2}]},1));
assert.throws(()=>validateDossierAdvice({items:[item,item]},2));
assert.throws(()=>validateDossierAdvice({items:[{...item,interpretation:"x".repeat(501)}]},1));
assert.throws(()=>validateDossierAdvice({items:[{...item,reviewQuestion:""}]},1));
console.log("IA documental: referências válidas, duplicidade e limites OK");
