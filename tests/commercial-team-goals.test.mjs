import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {goalInputCents,parseTeamGoals,parseTeamGoalSave,validGoalMonth} from "../lib/commercial-team-goals.ts";

const month="2026-12";
const target=(name="Comercial",id="76615cd2-208c-474e-beb9-6dd49d897380",cents=130055)=>({name,id,cents});
test("metas V108 validam mês, dinheiro em centavos e equipes sem duplicação",()=>{
 assert.equal(goalInputCents("1300,55"),130055);
 assert.equal(goalInputCents("10.20"),1020);
 for(const raw of ["0","-20","1.200,55","1e5","0,009","ABC"])assert.throws(()=>goalInputCents(raw));
 for(const raw of ["2026-00","2026-13","2026-2",null])assert.equal(validGoalMonth(raw),false);
 assert.throws(()=>parseTeamGoals([target(),target("Outra equipe")]));
 assert.throws(()=>parseTeamGoals([target("Técnica B2B"),target(" tecnica  b2b ","23703284-977e-4cf2-8529-96b6120cdca7")]));
 assert.throws(()=>parseTeamGoals([target("Comercial",undefined,0)]));
 assert.throws(()=>parseTeamGoals([target("Equi\u202epe")]));
 assert.throws(()=>parseTeamGoalSave({month,revision:1.1,goals:[]}));
 assert.deepEqual(parseTeamGoalSave({month,revision:2,goals:[target("  Comercial ")]}),{month,revision:2,goals:[target()]});
});

const route=stripTypeScriptTypes(await readFile(new URL("../app/api/automation/commercial-goals/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
const admin={role:"Administrador",companyId:"authorized",username:"operator"};
function fixture({session=admin,enabled="true",companyOk=true,query}={}){
 const calls=[];
 const {GET,POST}=runInNewContext(route+"\n({GET,POST})",{
  NextResponse:{json:(body,options)=>({body,...options})},
  sessionFromRequest:()=>session, primaryAutomationCompany:()=>"authorized", hasPermission:()=>true,
  validateCompanyAccess:async()=>({ok:companyOk}), process:{env:{PROAR_COMMERCIAL_TEAM_GOALS_ENABLED:enabled}},
  TextDecoder, parseTeamGoals, parseTeamGoalSave, validGoalMonth,
  automationSql:()=>({query:async(sql,params)=>{const args=Array.from(params);calls.push({sql,args});return query?query(sql,args):[];}}),
 });
 function req(search="",body,origin="https://proar.test"){
  const nextUrl=new URL("https://proar.test/api/automation/commercial-goals"+search);
  const request=new Request(nextUrl,{method:body===undefined?"GET":"POST",headers:{origin,"Content-Type":"application/json"},body});
  return {nextUrl,headers:request.headers,body:request.body};
 }
 return {get:(search="?month="+month)=>GET(req(search)),post:(body,origin)=>POST(req("",JSON.stringify(body),origin)),calls};
}

test("API V108 isola empresa, perfil, origem e chave de ativação antes do banco",async()=>{
 const blocked=[
  [fixture({session:null}),401],
  [fixture({session:{...admin,companyId:"other"}}),403],
  [fixture({session:{...admin,role:"Comercial"}}),403],
  [fixture({companyOk:false}),403],
  [fixture({enabled:"false"}),404],
 ];
 for(const [client,status] of blocked){
  assert.equal((await client.get()).status,status);assert.equal(client.calls.length,0);
 }
 const client=fixture();
 assert.equal((await client.post({month,revision:0,goals:[]},"https://other.test")).status,403);
 assert.equal((await client.post({month,revision:0,goals:[],actor:"forjado"})).status,400);
 assert.equal((await client.post("A".repeat(24001))).status,413);
 assert.equal(client.calls.length,0);
});

test("API V108 anexa revisões com autor da sessão e protege contra sobrescrita concorrente",async()=>{
 const stored=new Map();
 const client=fixture({query:(sql,args)=>{
  const [company,period,base,goals,actor]=args,key=company+"/"+period;
  const rows=stored.get(key)??[];
  if(sql.startsWith("SELECT"))return rows;
  assert.match(sql,/COALESCE\(\(SELECT max\(revision\)/);
  assert.match(sql,/ON CONFLICT \(company_id,goal_month,revision\) DO NOTHING/);
  if((rows[0]?.revision??0)!==base)return [];
  const row={revision:base+1,actor,createdAt:"2026-12-19T02:45:00Z"};
  stored.set(key,[{...row,goals:JSON.parse(goals)},...rows]);return [row];
 }});
 const payload={month,revision:0,goals:[target()]};
 const results=await Promise.all([client.post(payload),client.post(payload)]);
 assert.deepEqual(results.map(r=>r.status).sort(),[201,409],JSON.stringify(results));
 assert.equal((await client.post({month,revision:1,goals:[]})).status,201);
 const result=await client.get("?month="+month+"&companyId=other");
 assert.equal(result.status,200);assert.equal(result.headers["Cache-Control"],"private, no-store");
 assert.equal(result.body.history[0].goals.length,0);
 assert.equal(result.body.history[1].actor,"operator");
 assert.equal(result.body.history[1].goals[0].cents,130055);
 assert.deepEqual(client.calls.at(-1).args,["authorized",month]);
 assert.equal((await client.get("?month=2027-01")).body.history.length,0);
});
