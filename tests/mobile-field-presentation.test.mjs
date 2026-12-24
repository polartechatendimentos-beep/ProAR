import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fieldDateTime,hasFieldDraftChanges,allowedMobileOrder} from "../lib/mobile-field-presentation.ts";

const order={id:"OS-demo",executedService:"Limpeza",diagnosis:"Inspecionado",observations:"Nota",measurements:{tension:"220"},equipmentIds:["EQ-1","EQ-2"],mobileChecklist:{vacuum:true},equipmentLabelAbsent:false};
const unchanged={version:0,report:"Limpeza",diagnosis:"Inspecionado",observations:"Nota",measurements:{tension:"220"},equipmentIds:["EQ-2","EQ-1"],checklist:{vacuum:true,extra:false},before:"",after:"",signature:"",signerName:"",savedAt:0};

test("eventos no Mobile usam data/hora explícitas de Brasília, sem reproduzir ISO bruto",()=>{
 const value=fieldDateTime("2026-12-24T01:30:00Z");
 assert.match(value,/23\/12\/2026,? 22:30/);
 assert.equal(value,fieldDateTime(Date.parse("2026-12-24T01:30:00Z")));
 assert.equal(fieldDateTime("2026-12-23T22:30:00"),"Horário não confirmado");
 assert.equal(fieldDateTime("invalid"),"Horário não confirmado");
});
test("abrir uma OS preenchida não cria rascunho falso; edições e remoções exigem preservação",()=>{
 assert.equal(hasFieldDraftChanges(unchanged,order),false);
 for(const change of [{report:""},{diagnosis:"Corrigido"},{observations:""},{measurements:{}},{checklist:{vacuum:false}},{equipmentIds:[]},{beforePhotos:["photo"]},{equipmentLabelPhotos:["label"]},{after:"photo"},{signature:"sig"},{signerName:"Nome"},{equipmentLabelAbsent:true},{pendingSubmission:{command:{action:"finish"}}}]) {
   assert.equal(hasFieldDraftChanges({...unchanged,...change},order),true,JSON.stringify(change));
 }
 assert.equal(hasFieldDraftChanges({...unchanged,measurements:{blank:"",tension:"220"}},order),false);
});
test("somente OS do retrato autorizado pode ser aberta; ID do rascunho não autoriza acesso",()=>{
 assert.equal(allowedMobileOrder([order],"OS-demo"),order);
 assert.equal(allowedMobileOrder([],"OS-demo"),undefined);
 const shell=readFileSync(new URL("../components/ProARFieldMobile.tsx",import.meta.url),"utf8");
 assert.match(shell,/const current = allowedMobileOrder\(orders,selected\)/);
 assert.doesNotMatch(shell,/current = .+pendingOrders\.find/);
});
test("consulta de confirmação sem OS no retrato só pode devolver recibo já existente",()=>{
 const route=readFileSync(new URL("../app/api/mobile/orders/route.ts",import.meta.url),"utf8");
 const check=route.indexOf("if(confirmationOnly)return reply(");
 assert.ok(check>route.indexOf("if(replay){"));
 assert.ok(check<route.indexOf("await activeJourneyContext(session)"));
 assert.match(route,/if\(!confirmed\|\|!assignedToSession/);
 const recovery=readFileSync(new URL("../components/MobileRecoveryPanel.tsx",import.meta.url),"utf8");
 assert.match(recovery,/confirmationOnly\?\{"x-proar-confirmation-only":"1"\}/);
 assert.match(recovery,/!authorized&&pending\?\.sentAt&&!pending.blocked/);
 assert.match(recovery,/if\(confirmationOnly\)\{setNotice/);
});
test("autosave não escreve a projeção inicial apenas por abri-la",()=>{
 const editor=readFileSync(new URL("../components/FieldOrderEditor.tsx",import.meta.url),"utf8");
 const auto=editor.slice(editor.indexOf("if(!draftReady || olderDraft"),editor.indexOf("const flush="));
 assert.match(auto,/if\(!hasPreservedDraft.current&&!hasFieldDraftChanges\(value,order\)\)\{latestDraft.current=null;return;\}/);
 assert.match(auto,/latestDraft.current=value/);
});
test("recuperação de texto da nuvem mantém evidências locais incluindo etiqueta",()=>{
 const cloud=readFileSync(new URL("../components/MobileCloudDrafts.tsx",import.meta.url),"utf8");
 assert.match(cloud,/equipmentLabelPhotos:local\?\.equipmentLabelPhotos\|\|\[\]/);
 assert.match(cloud,/equipmentLabelAbsent:local\?\.equipmentLabelAbsent\?\?body\.draft\.equipmentLabelAbsent/);
 assert.match(cloud,/if\(!online\|\|!navigator\.onLine\)/);
});
