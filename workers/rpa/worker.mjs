// Run on a dedicated, non-privileged host with Playwright installed separately.
// This worker has no arbitrary URLs, selectors, scripts, or form submission operations.
import {chromium} from "playwright";
const base=process.env.PROAR_RPA_BASE_URL||"";
const secret=process.env.PROAR_RPA_WORKER_SECRET||"";
const origin=new URL(base);
if(origin.protocol!=="https:"||origin.username||origin.password||origin.pathname!=="/"||origin.search||origin.hash||secret.length<32)throw Error("Configuração RPA inválida.");
const endpoint=new URL("/api/automation/rpa/worker",origin);
const allowed=new URL("https://pncp.gov.br/app/editais");
async function api(body){
 const response=await fetch(endpoint,{method:"POST",redirect:"error",headers:{"Authorization":"Bearer "+secret,"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error("Falha na comunicação com a fila.");
 return response.json();
}
async function probe(){
 let browser;
 const started=Date.now();
 try{
  browser=await chromium.launch({headless:true,chromiumSandbox:true,timeout:12000});
  const context=await browser.newContext({acceptDownloads:false,serviceWorkers:"block",ignoreHTTPSErrors:false});
  await context.route("**/*",async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin!==allowed.origin||!["GET","HEAD"].includes(req.method()))return route.abort();
   await route.continue();
  });
  await context.routeWebSocket("**/*",ws=>ws.close());
  const page=await context.newPage();
  const response=await page.goto(allowed.href,{waitUntil:"domcontentloaded",timeout:25000});
  if(!response||!response.ok()||new URL(page.url()).origin!==allowed.origin)return {success:false,code:"http_failed"};
  return {success:true,httpStatus:response.status(),title:(await page.title()).slice(0,200),elapsedMs:Math.min(60000,Date.now()-started)};
 }catch{return {success:false,code:"navigation_failed"};}
 finally{if(browser)await browser.close().catch(()=>{});}
}
const {job}=await api({operation:"claim"});
if(job){
 const result=job.job_kind==="pncp_public_probe"?await probe():{success:false,code:"worker_failed"};
 await api({operation:"finish",id:job.job_id,token:job.token,...result});
 console.log("RPA: execução registrada.");
}else console.log("RPA: nenhuma tarefa disponível.");
