const plain=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();

export function orderCardNextStep(order:{status:string;tech:string;date:string;time:string}) {
 const status=plain(order.status||"");
 if(/cancelad|finalizad|concluid|faturad|encerrad/.test(status))return null;
 if(/(?:aguard|pendent|falta).*assinatura/.test(status))return "Coletar assinatura";
 if(/(?:aguard|pendent|falta).*(?:peca|material)/.test(status))return "Acompanhar peça ou material";
 if(/(?:aguard|pendent).*aprovacao/.test(status))return "Acompanhar aprovação";
 if(/rascunho/.test(status))return "Conferir dados e agendar";
 if(!order.tech||/^(?:a definir|nao definid[oa]|sem tecnico|tecnico a definir)$/.test(plain(order.tech)))return "Definir técnico";
 if(!order.date||!/^([01]\d|2[0-3]):[0-5]\d$/.test(order.time||""))return "Definir data ou horário";
 return null;
}
