import { actionPhone, prepareDeskAction, type ActionState } from "./chatdesk-actions.ts";

const normalize=(v:unknown)=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").trim();
export function deskCatalog(state:ActionState,query:string){
 const terms=normalize(query).split(/\s+/).filter(Boolean);
 if(normalize(query).length<2)return [];
 return (["Serviços","Produtos"] as const).flatMap(module=>(state.moduleRecords[module]||[]).filter(row=>{
   const hay=normalize([row.name,row.description,row.category,row.sku,row.id].join(" "));
   return !/inativ|cancelad|excluid/.test(normalize(row.status))&&terms.every(term=>hay.includes(term));
 }).flatMap(row=>typeof row.id==="string"&&typeof row.name==="string"?[{id:row.id,name:row.name,kind:module==="Serviços"?"Serviço":"Produto",unit:String(row.unitOfMeasure||"un"),price:typeof row.value==="number"&&Number.isFinite(row.value)&&row.value>=0?row.value:null}]:[])).slice(0,25);
}
/** Read-only simulation through the same conflict validator as actual booking.
 * Never save the returned state or represent a simulation as a reservation. */
export function deskAgendaCheck(state:ActionState,input:{phone:string;date:string;time:string;duration:number;tech:string},now=new Date()){
 const phone=actionPhone(input.phone);
 const matches=state.customers.filter(row=>[row.phone,row.whatsapp].some(value=>{try{return actionPhone(value)===phone;}catch{return false;}}));
 if(matches.length!==1)return {available:false,message:"Vincule um cadastro único ao telefone antes de consultar a programação."};
 const customer=matches[0];
 const address=String(customer.address||"").trim();
 if(!address)return {available:false,message:"O cadastro precisa de endereço para conferir a programação."};
 try{
   prepareDeskAction(state,{kind:"schedule",fields:[String(customer.id),input.date,input.time,String(input.duration),input.tech,"Consulta de disponibilidade — sem reserva",address]},"00000000-0000-4000-a000-000000000001",now);
   return {available:true,message:"Nenhum conflito detectado nesta consulta. Confirme expediente, deslocamento e programação antes de reservar."};
 }catch{return {available:false,message:"Não foi possível validar o horário. Confira conflitos, cadastro, técnico, duração e data na Agenda."};}
}
