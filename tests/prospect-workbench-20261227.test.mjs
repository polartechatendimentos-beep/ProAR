import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {parseProspectResults,prospectSegments} from "../lib/chatdesk-prospect.ts";
import {prospectQuickSegments,prospectQuickDraft,prospectWorkbenchCounts,prospectWorkbenchMatches,prospectWorkbenchCsv,fillPendingProspectContact,prospectTriage,prospectTriageOptions} from "../lib/chatdesk-prospect-workbench.ts";
import {canPrepareSdr} from "../lib/chatdesk-prospect-sdr.ts";

test("radar preenche somente dados públicos válidos e deixa revisão pendente",()=>{
 const source={type:"node",id:11,lat:0.01,lon:0,tags:{name:"Clínica Exemplo","contact:phone":"(17) 3234-5678","contact:email":"contato@example.org",website:"https://example.org","addr:city":"São José do Rio Preto"}};
 const [defaultLead]=parseProspectResults([source],0,0,60,25);
 assert.equal(defaultLead.contact.phone,"");assert.equal(defaultLead.contact.email,"");
 const [lead]=parseProspectResults([source],0,0,60,25,true);
 assert.equal(lead.contact.phone,"551732345678");
 assert.equal(lead.contact.email,"contato@example.org");
 assert.equal(lead.contact.website,"https://example.org/");
 assert.equal(lead.contact.source,lead.source);
 assert.equal(lead.contact.review,"pendente");
 assert.equal(lead.status,"revisar");
 assert.equal(canPrepareSdr({...lead,status:"qualificado"},"whatsapp"),false);
 assert.equal(canPrepareSdr({...lead,status:"qualificado"},"email"),false);
});
test("um canal inválido não invalida dados restantes nem inventa contato",()=>{
 const [lead]=parseProspectResults([{type:"way",id:2,center:{lat:0,lon:0},tags:{name:"Empresa Teste",phone:"123",email:"invalido",website:"https://example.org"}}],0,0,60,25,true);
 assert.equal(lead.contact.phone,"");assert.equal(lead.contact.email,"");assert.equal(lead.contact.website,"https://example.org/");
 const [unknown]=parseProspectResults([{type:"node",id:3,lat:0,lon:0,tags:{name:"Sem dados",phone:"123",website:"javascript:alert(1)"}}],0,0,60,25,true);
 assert.equal(unknown.contact,undefined);
});
test("presets cinco segmentos são suportados e utilizam o cadastro da empresa atual",()=>{
 assert.equal(prospectQuickSegments.length,5);
 assert.ok(prospectQuickSegments.every(p=>prospectSegments.some(s=>s.label===p.segment)));
 const d=prospectQuickDraft("Empresa Exemplo","Drogarias");assert.ok(d.draft.includes("Empresa Exemplo"));assert.ok(d.draft.includes("drogarias"));assert.match(d.draft,/não receber novas comunicações/);assert.ok(!d.draft.includes("PolarTech"));
});
test("busca acentos e canais publicados sem confundir bloqueio com qualificação",()=>{
 const lead={id:"a",name:"Clínica São José",city:"Mirassol",contact:{website:"",phone:"551732345678",email:"",review:"pendente"},status:"revisar"};
 const blocked={...lead,id:"b",status:"qualificado",contact:{...lead.contact,review:"nao_contatar"}};
 assert.ok(prospectWorkbenchMatches(lead,"clinica mirassol","comTelefone"));assert.ok(!prospectWorkbenchMatches(lead,"clinica","comEmail"));assert.ok(!prospectWorkbenchMatches(lead,"outro","todos"));
 assert.equal(prospectWorkbenchCounts([lead,blocked]).qualified,0);assert.equal(prospectWorkbenchCounts([lead,blocked]).blocked,1);assert.equal(prospectWorkbenchCounts([lead,blocked]).withData,2);
});
test("painel mantém confirmação ao mudar de pesquisa e mostra resultado paginado",()=>{
 const panel=readFileSync(new URL("../app/atendimento/ProspectPanel.tsx",import.meta.url),"utf8"),library=readFileSync(new URL("../app/atendimento/ProspectLibrary.tsx",import.meta.url),"utf8");
 assert.match(panel,/visible\.slice\(0,leadLimit\)/);assert.match(panel,/prospectWorkbenchMatches/);assert.match(panel,/\[includeContacts,setIncludeContacts\]=useState\(false\)/);assert.match(panel,/WhatsApp exige autorização registrada/);assert.match(library,/if\(!onSegment\|\|busy\|\|searchBusy\|\|!confirmReplace\(\)\)return/);
 assert.match(library,/visiblePlans\.map/);
});

test("CSV exporta lista de trabalho, mantém revisão explícita e neutraliza fórmulas",()=>{
 const lead={id:"a",name:"=HYPERLINK(1)",city:"Mirassol",source:"https://example.org",distance:2.5,status:"revisar",contact:{phone:"551732345678",email:"",website:"",review:"pendente"}};
 const csv=prospectWorkbenchCsv([lead]);assert.ok(csv.startsWith("\uFEFF"));assert.match(csv,/"Revisão \(não é autorização\)"/);assert.ok(csv.includes("\"'=HYPERLINK(1)\""));assert.ok(csv.includes('"pendente"'));assert.ok(csv.includes('"2,5"'));
});

test("prospecção tem acesso direto para administrador na barra lateral",()=>{
 const page=readFileSync(new URL("../app/atendimento/page.tsx",import.meta.url),"utf8");
 assert.match(page,/queue\.actor\.admin&&<button type="button" title="Prospecção IA" aria-label="Prospecção IA"/);
 assert.match(page,/adminTabs\.filter\(item=>item!=="Automações"&&item!=="Prospecção IA"\)/);
});

test("nova consulta preenche campos vazios do mesmo registro sem sobrescrever decisão ou dados do operador",()=>{
 const contact={website:"",phone:"",email:"",source:"OSM",review:"pendente",notes:""};
 const lead={id:"osm:node:10",name:"Empresa A",city:"Mirassol",source:"OSM",distance:2,status:"revisar",contact};
 const incoming={...lead,contact:{...contact,phone:"551732345678",email:"contact@example.org"}};
 assert.equal(fillPendingProspectContact(lead,incoming).contact.phone,"551732345678");
 for(const review of ["revisado","nao_contatar"]){const locked={...lead,contact:{...contact,review}};assert.equal(fillPendingProspectContact(locked,incoming),locked);}
 const local={...lead,contact:{...contact,source:"Site verificado",email:"local@example.org"}};assert.equal(fillPendingProspectContact(local,incoming),local);
 assert.equal(fillPendingProspectContact(lead,{...incoming,id:"osm:node:11"}),lead);
});

test("fila comercial indica uma próxima ação sem considerar revisão como consentimento",()=>{
 const contact={website:"",phone:"5517991234567",email:"",source:"Site oficial",review:"revisado",notes:""};
 const base={id:"a",name:"Empresa A",city:"Mirassol",source:"Site oficial",distance:5,status:"qualificado",contact};
 const leads=[base,{...base,id:"b",name:"Empresa B",contact:undefined},{...base,id:"c",name:"Empresa C",contact:{...contact,phone:"5517991234568",review:"pendente"}},{...base,id:"d",name:"Empresa D",contact:{...contact,phone:"5517991234569"},sdrDraft:{channel:"whatsapp",subject:"",message:"Rascunho",source:"local"}},{...base,id:"e",name:"Empresa E",status:"descartado",contact:undefined}];
 const before=JSON.stringify(leads);
 const rows=prospectTriage(leads,{email:true,whatsapp:true});
 assert.deepEqual([...rows.values()].map(r=>r.bucket),["preparar","semCanal","revisar","rascunho","excluido"]);
 assert.equal(prospectTriageOptions.length,6);
 assert.equal(JSON.stringify(leads),before);
 assert.equal(prospectTriage([base],{email:true,whatsapp:false}).get("a").bucket,"semCanal");
 assert.match(rows.get("d").reason,/autorização ainda necessárias/);
});
test("fila identifica nomes e canais coincidentes sem mesclar nem substituir cadastros",()=>{
 const contact={website:"",phone:"551732365828",email:"",source:"Site oficial",review:"revisado",notes:""};
 const a={id:"a",name:"Drogaria Unidade A",city:"Mirassol",source:"Site oficial",distance:5,status:"qualificado",contact};
 const b={...a,id:"b",name:"Drogaria Unidade B"};
 const c={...a,id:"c",name:"Clínica São José",contact:undefined};
 const d={...c,id:"d",name:"Clinica Sao Jose"};
 const e={...d,id:"e",city:"Outra cidade"};
 const rows=prospectTriage([a,b,c,d,e],{email:true,whatsapp:true});
 for(const id of ["a","b","c","d"])assert.equal(rows.get(id).bucket,"duplicidade");
 assert.equal(rows.get("e").bucket,"semCanal");assert.equal(rows.size,5);
});
test("bloqueio de canal compartilhado tem precedência sobre duplicidade e qualificação",()=>{
 const contact={website:"",phone:"551732365828",email:"",source:"Site oficial",review:"revisado",notes:""};
 const a={id:"a",name:"Unidade A",city:"Mirassol",source:"Site",distance:5,status:"qualificado",contact};
 const b={...a,id:"b",name:"Unidade B",distance:80,contact:{...contact,review:"nao_contatar"}};
 const rows=prospectTriage([a,b],{email:true,whatsapp:true});
 assert.equal(rows.get("a").bucket,"excluido");assert.equal(rows.get("a").blocked,true);assert.equal(rows.get("a").duplicate,true);assert.equal(rows.get("b").blocked,true);
});
test("painel mostra fila de triagem e preserva filtros e bloqueios",()=>{
 const panel=readFileSync(new URL("../app/atendimento/ProspectPanel.tsx",import.meta.url),"utf8");
 assert.match(panel,/prospectTriage\(leads,\{email,whatsapp\}\)/);
 assert.match(panel,/aria-pressed=\{triageFilter===option.key\}/);
 assert.match(panel,/nextAction\?\.blocked\|\|!supported/);
 assert.match(panel,/triageFilter==="todos"\|\|triage\.get\(l.id\)\?\.bucket===triageFilter/);
 assert.match(panel,/Alertas são locais à pesquisa; não concedem consentimento/);
});
