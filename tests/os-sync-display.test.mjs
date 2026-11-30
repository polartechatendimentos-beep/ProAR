import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {runInNewContext} from "node:vm";
import * as osDisplay from "../lib/os-sync-display.ts";

const {mobileOsQueueDisplay}=osDisplay;
const ready={blocked:false,changed:false,pending:true,sent:false,local:true,connected:true,authorized:true,busy:false};

test("mobile distingue rascunho, fila, tentativa e revisão sem prometer conclusão",()=>{
 assert.equal(mobileOsQueueDisplay({...ready,pending:false}).label,"Rascunho salvo neste aparelho");
 assert.equal(mobileOsQueueDisplay(ready).label,"Aguardando envio");
 assert.equal(mobileOsQueueDisplay({...ready,sent:true}).label,"Confirmação do servidor pendente");
 assert.equal(mobileOsQueueDisplay({...ready,blocked:true,sent:true}).label,"Revisão necessária");
 assert.equal(mobileOsQueueDisplay({...ready,connected:false}).canRetry,false);
 assert.equal(mobileOsQueueDisplay({...ready,authorized:false}).canRetry,false);
 assert.equal(mobileOsQueueDisplay({...ready,requiresEditor:true}).showRetry,false);
});
test("conflito sem envio exige revisão, mas operação enviada conserva a consulta pelo identificador",()=>{
 assert.equal(mobileOsQueueDisplay({...ready,changed:true}).showRetry,false);
 assert.equal(mobileOsQueueDisplay({...ready,changed:true,sent:true,requiresEditor:true}).canRetry,true);
 assert.equal(mobileOsQueueDisplay({...ready,blocked:true,changed:true,sent:true}).showRetry,false);
});

test("lista de OS do portal exibe estado e próxima ação sem confirmar o pedido",()=>{
 const require=createRequire(import.meta.url);
 const ts=require("typescript");
 const React=require("react");
 const {renderToStaticMarkup}=require("react-dom/server");
 const source=readFileSync(new URL("../components/DesktopOsDrafts.tsx",import.meta.url),"utf8");
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};
 runInNewContext(js,{exports:mod.exports,module:mod,require:name=>{
  if(name.endsWith(".module.css"))return {__esModule:true,default:new Proxy({},{get:(_,key)=>String(key)})};
  return name==="../lib/os-sync-display"?osDisplay:require(name);
 }});
 const queue=(props={})=>renderToStaticMarkup(React.createElement(mod.exports.DesktopOsDrafts,{
  drafts:[{intent:{creationRequestId:"local-order-1",client:"Cliente Norte",status:"Agendada"}}],
  busy:"",online:false,canCreate:true,technicians:[],onSend(){},onDiscard(){},onRevise(){},...props,
 }));
 const offline=queue();
 assert.match(offline,/Sem internet • aguardando envio/);
 assert.match(offline,/Volte a esta lista quando a conexão retornar/);
 assert.match(offline,/<button[^>]*disabled=""[^>]*>Enviar e verificar horário<\/button>/);
 assert.match(queue({online:true}),/Aguardando envio manual/);
 assert.match(queue({online:true,busy:"local-order-1"}),/Verificando no servidor/);
 assert.match(queue({drafts:[{intent:{creationRequestId:"local-order-2",client:"Cliente Norte",status:"Agendada"},review:"Horário ocupado"}]}),/Revisão necessária[\s\S]*Horário ocupado/);
});
