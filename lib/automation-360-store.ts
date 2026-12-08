
import {createHash} from "node:crypto";
import {after} from "next/server";
import {AutomationInput,emptyAutomation,processQueue,queueEvents,type Automation360,type Event} from "./automation-360";
import {databaseFetch} from "./supabase-rest";
import {commitJsonState} from "./state-commit";
import {tenantHeaders} from "./tenant-rest";
import {recordSystemIncident} from "./system-observability";

export function automationCompany(session:{companySlug?:string},companyId:string){
 return String(session.companySlug||"").trim().toLowerCase()===String(process.env.PROAR_PRIMARY_COMPANY_SLUG||"polartech").trim().toLowerCase()
  ? process.env.PROAR_PRIMARY_COMPANY_ID||"polartech-principal" : companyId;
}

type Db={url:string;key:string};
const idFor=(companyId:string)=>"automation-360:"+createHash("sha256").update(companyId).digest("hex");

export async function readAutomation360(db:Db,companyId:string){
 const response=await databaseFetch(db.url+"/rest/v1/proar_state?select=payload&id=eq."+idFor(companyId)+"&limit=1",{headers:tenantHeaders(db.key),cache:"no-store"});
 if(!response.ok)throw new Error("Fila interna indisponível.");
 const rows=await response.json() as {payload:Automation360}[];
 if(!Array.isArray(rows)||rows.length>1)throw new Error("Fila interna inválida.");
 const saved=rows[0]?.payload;
 if(rows.length&&(!saved||saved.companyId!==companyId||!Number.isSafeInteger(saved.revision)||saved.revision<1||![saved.queue,saved.rules,saved.runs,saved.processed].every(Array.isArray)))throw new Error("Fila interna inválida.");
 return saved??emptyAutomation(companyId);
}

export async function writeAutomation360(db:Db,previous:Automation360,next:Automation360){
 if(previous.companyId!==next.companyId)throw new Error("Empresa inválida.");
 if(next===previous)return previous;
 const state={...next,revision:previous.revision+1};
 const saved=await commitJsonState(databaseFetch,db.url,tenantHeaders(db.key),idFor(previous.companyId),previous.revision?previous:null,state);
 if(saved.ok)return state;
 if(saved.conflict)return null;
 throw new Error("Não foi possível salvar a fila interna.");
}

export function captureAutomation360(db:Db,companyId:string,events:Event[]){
 if(!events.length)return;
 after(async()=>{
  try{
   for(let attempt=0;attempt<5;attempt++){
    const previous=await readAutomation360(db,companyId);
    const queued=queueEvents(previous,events);
    if(queued===previous)return;
    if(await writeAutomation360(db,previous,queued))return;
   }
   throw new Error("Eventos não registrados por conflito concorrente.");
  }catch(error){
   await recordSystemIncident({companyId,module:"Automação 360",operation:"Registrar gatilhos internos",error,code:"PROAR-DB-001",route:"/api/automation-360"}).catch(()=>false);
  }
 });
}

export async function drainAutomation360(db:Db,companyId:string){
 for(let attempt=0;attempt<3;attempt++){
  const current=await readAutomation360(db,companyId);
  try{
   const next=processQueue(current,new Date().toISOString());
   if(next===current)return 0;
   if(await writeAutomation360(db,current,next))return current.queue.length-next.queue.length;
  }catch(error){if(error instanceof AutomationInput)return 0;throw error;}
 }
 return 0;
}
