import test from "node:test";
import assert from "node:assert/strict";
import {activityModule,activityActorKey,activityActorOptions} from "../lib/activity-filter-options.ts";
test("filter options use module names instead of customer names, without losing legacy events",()=>{
 assert.equal(activityModule({module:"ordens de servico"}),"Ordens de serviço");
 assert.equal(activityModule({module:"PREFEITURA MUNICIPAL DE BALSAMO"}),"Outros registros");
 assert.equal(activityModule({}),"Sistema");
});
test("operator case is normalized, a named label wins and unknown identities stay separate",()=>{
 const rows=[{user:"tiago.viana"},{user:"Tiago.Viana",displayName:"Tiago Viana"},{user:"TIAGO.VIANA"},{user:"outro",displayName:"Tiago Viana"},{displayName:"Sem login"}];
 assert.equal(activityActorOptions(rows).length,2);
 assert.equal(activityActorOptions(rows).find(x=>x.key==="tiago.viana").label,"Tiago Viana (tiago.viana)");
 assert.equal(activityActorKey(rows[2]),"tiago.viana");
 assert.equal(activityActorKey(rows[4]),"");
});
