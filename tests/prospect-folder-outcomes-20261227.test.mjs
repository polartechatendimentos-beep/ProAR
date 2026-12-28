import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {prospectFolderOutcome,prospectFolderOutcomeCounts} from "../lib/chatdesk-prospect-folder-outcomes.ts";
const company="test",phone="5517991234567",account="551721222806";
const origin={channel:"principal",accountNumber:account,instance:"main"};
const lead={id:"l",name:"Empresa",city:"Mirassol",contact:{phone,review:"revisado"}},plan={id:"p",name:"Clínicas",leads:[lead]};
const folder={id:"f",providerMessageId:"provider",direction:"out",at:"2026-12-27T10:00:00Z",origin,status:"accepted",prospectFolder:{planId:"p",leadId:"l",planName:"Clínicas"},text:"Arte comercial"};
const response={id:"i",direction:"in",at:"2026-12-27T10:30:00Z",origin,replyToId:"provider",text:"Tenho interesse"};
const chat={companyId:company,phone,optOut:false,messages:[folder,response]};
test("aceite, entrega e resposta citada são medidas distintas",()=>{
 const accepted=prospectFolderOutcome(company,plan,lead,{...chat,messages:[folder]});
 assert.equal(accepted.delivery,"aceito");assert.equal(accepted.response,"sem_vinculo");
 const delivered=prospectFolderOutcome(company,plan,lead,{...chat,messages:[{...folder,deliveryStatus:"delivered"},response]});
 assert.equal(delivered.delivery,"entregue");assert.equal(delivered.response,"interesse");
 const counts=prospectFolderOutcomeCounts([accepted,delivered]);assert.deepEqual(counts,{records:2,accepted:2,delivered:1,responses:1,interest:1,pending:1,attention:0});
});
test("sem inferência por texto, proximidade, outra empresa ou pesquisa",()=>{
 assert.equal(prospectFolderOutcome(company,plan,lead,{...chat,messages:[{...folder,prospectFolder:undefined},response]}).delivery,"sem_registro");
 assert.equal(prospectFolderOutcome(company,plan,lead,{...chat,messages:[folder,{...response,replyToId:undefined}]}).response,"sem_vinculo");
 assert.equal(prospectFolderOutcome(company,plan,lead,{...chat,companyId:"other"}).delivery,"origem_conferir");
 assert.equal(prospectFolderOutcome(company,plan,lead,{...chat,messages:[{...folder,prospectFolder:{...folder.prospectFolder,leadId:"other"}},response]}).delivery,"sem_registro");
 assert.equal(prospectFolderOutcome(company,plan,lead,{...chat,messages:[folder,{...response,origin:{...origin,instance:"other"}}]}).response,"sem_vinculo");
});
test("último folder incerto, bloqueado e recusa ficam separados dos resultados de entrega",()=>{
 const unknown={...folder,id:"next",providerMessageId:undefined,status:"unknown",at:"2026-12-27T11:00:00Z"};
 const current=prospectFolderOutcome(company,plan,lead,{...chat,messages:[folder,response,unknown]});
 assert.equal(current.delivery,"incerto");assert.equal(current.response,"sem_vinculo");
 const optout=prospectFolderOutcome(company,plan,lead,{...chat,optOut:true,messages:[folder]});
 const unavailable=prospectFolderOutcome(company,plan,lead,null,true);
 assert.equal(optout.optOut,true);assert.equal(unavailable.delivery,"indisponivel");
 assert.deepEqual(prospectFolderOutcomeCounts([current,optout,unavailable]),{records:3,accepted:1,delivered:0,responses:0,interest:0,pending:0,attention:2});
});
test("consulta paginada, administrativa e somente leitura sem disparo ou modificação",()=>{
 const route=readFileSync(new URL("../app/api/atendimento/prospeccao/campanhas/resultados/route.ts",import.meta.url),"utf8");
 const ui=readFileSync(new URL("../app/atendimento/ProspectFolderResults.tsx",import.meta.url),"utf8");
 assert.match(route,/if\(!access\?\.actor.admin\)return reply/);assert.match(route,/readProspectState\(access.companyId\)/);assert.match(route,/readChat\(access.companyId,phone,sender.storageChannel\)/);
 assert.match(route,/leads.slice\(offset,offset\+PAGE_SIZE\)/);
 assert.doesNotMatch(route,/export async function POST|changeChat|dispatchEvolutionJob/);
 assert.match(ui,/Totais somente da página/);assert.match(ui,/ausência de resposta vinculada não significa/);
});
