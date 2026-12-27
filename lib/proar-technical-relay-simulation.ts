import {planTechnicalRelay,type RelayCase} from "./proar-technical-relay.ts";
export const relayScenarios=["continuar","segundo_tecnico","origem_incorreta","confirmacao_errada","expirado","cliente_optout"] as const;
export type RelayScenario=typeof relayScenarios[number];
export function simulateTechnicalRelay(scenario:RelayScenario,now=Date.now()){
 const companyId="simulacao-sem-envio",connection={channel:"principal",accountNumber:"5517999990000",instance:"simulacao"},customerPhone="5517999990010",staffA="5517999990011",staffB="5517999990012",reference="TESTE1234";
 let state:RelayCase={companyId,reference,connection,customerPhone,recipientPhones:[staffA,staffB],expiresAt:now+30*60_000,processed:[]};
 const live={companyId,customerPhone,connection,handoffPending:true,optOut:false,assignedInCentral:false};
 const timeline:{sender:string;command:string;status:string;reply:string}[]=[];
 function step(id:string,phone:string,text:string,time=now,overrides={}){
  const result=planTechnicalRelay(state,{companyId,phone,origin:connection,id,text,at:time},{...live,...overrides},time);
  state=result.state;timeline.push({sender:phone===staffA?"Técnico A":"Técnico B",command:text,status:result.status,reply:result.reply});return result;
 }
 step("claim",staffA,"ASSUMIR "+reference);
 if(scenario==="segundo_tecnico")step("claim2",staffB,"ASSUMIR "+reference);
 else if(scenario==="origem_incorreta"){
  const result=planTechnicalRelay(state,{companyId,phone:staffA,origin:{...connection,instance:"outra"},id:"wrong",text:"RESPONDER "+reference+" Teste",at:now},live,now);
  timeline.push({sender:"Técnico A",command:"Responder por outra conexão",status:result.status,reply:result.reply});
 }else{
  step("draft",staffA,"RESPONDER "+reference+" Vamos avaliar o equipamento e retornar por este canal.",now+1000);
  const token=state.draft?.token??"0000000000";
  const result=step("confirm",staffA,"CONFIRMAR ENVIO "+reference+" "+(scenario==="confirmacao_errada"?"0000000000":token),scenario==="expirado"?now+31*60_000:now+2000,scenario==="cliente_optout"?{optOut:true}:{});
  if(result.dispatch)timeline.push({sender:"Simulação ProAR",command:"Destino original verificado; envio apenas planejado, não realizado",status:"ready_to_dispatch",reply:"Nenhuma mensagem real foi enviada."});
 }
 return {scenario,reference,timeline,notice:"Simulação fictícia: sem enviar WhatsApp, acessar clientes ou alterar o ERP."};
}
