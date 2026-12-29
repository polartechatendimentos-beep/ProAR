export type RadarEvidence="none"|"snapshot"|"confirmed";
export type RadarQueryState="pending"|"filters-changed"|"unconfirmed"|"partial"|"available";

export function radarEvidence(result:{data?:unknown;lastScan?:unknown;sourceDiagnostics?:unknown}):RadarEvidence{
 if(!Array.isArray(result.data))return "none";
 if(Array.isArray(result.sourceDiagnostics)&&result.sourceDiagnostics.some(item=>item&&typeof item==="object"&&item.status==="ok"))return "confirmed";
 // A stored monitor snapshot isn't a direct search, even if its list is empty.
 if(typeof result.lastScan==="string"&&Number.isFinite(Date.parse(result.lastScan)))return "snapshot";
 return "none";
}

export function radarQueryState(input:{loading:boolean;filtersChanged:boolean;evidence:RadarEvidence;partial:boolean;warning:string}):RadarQueryState{
 if(input.loading)return "pending";
 if(input.filtersChanged)return "filters-changed";
 if(input.evidence==="none")return "unconfirmed";
 if(input.evidence==="snapshot"||input.partial||Boolean(input.warning))return "partial";
 return "available";
}

export function radarQueryCopy(state:RadarQueryState,count:number){
 const countText=`${count} oportunidade(s) carregada(s)`;
 const current=state==="available"||state==="partial";
 switch(state){
  case "pending":return{title:"Consultando portais",count:count?countText+" · consulta em andamento":"Quantidade ainda não confirmada",emptyTitle:"Pesquisa em andamento",emptyDetail:"Aguarde a resposta das fontes. Nenhum resultado ainda não significa ausência de editais.",current};
  case "filters-changed":return{title:"Filtros alterados",count:"Aplique a busca para confirmar os resultados",emptyTitle:"Busca pendente de atualização",emptyDetail:"Os filtros mudaram. Aplique a busca para consultar os portais com os novos parâmetros.",current};
  case "unconfirmed":return{title:"Consulta sem confirmação",count:count?countText+" · dados anteriores ou não confirmados":"Quantidade indisponível",emptyTitle:"Resultado ainda não confirmado",emptyDetail:"Nenhuma fonte respondeu de forma verificável. Consulte novamente; não é possível concluir que não há editais.",current};
  case "partial":return{title:"Consulta parcial / base anterior",count:count?countText+" · cobertura parcial":"Nenhum resultado confirmado nesta cobertura",emptyTitle:"Nenhum resultado na cobertura disponível",emptyDetail:"A busca foi parcial ou utilizou dados salvos. Outras fontes ou municípios podem conter editais; confira a cobertura e atualize.",current};
  case "available":return{title:"Fontes consultadas",count:countText,emptyTitle:"Nenhum resultado nestes filtros",emptyDetail:"Nenhuma oportunidade compatível nas fontes que responderam nesta consulta. Não comprova inexistência de edital em outros portais.",current};
 }
}
