/** Conservative, read-only interpretation of customer messages. No product,
 * stock, sale, installation, voltage or delivery promise is inferred. */
const fold=(text:string)=>text.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().replace(/\s+/g," ").trim();

export function customerNeedsPromptAttention(text:string){
 const q=fold(text);
 return /\b(?:me socorre|nos socorre|me ajude urgente|nao posso esperar|preciso (?:de ajuda )?urgente|nao (?:consigo|conseguimos) dormir|(?:sem|nao estamos conseguindo) dormir)\b/.test(q)
   || /\b(?:[\d]+|duas|tres|quatro|cinco) noites? sem (?:dormir|descansar)\b/.test(q)
   || /\b(?:preciso|queria|necessito)\b.{0,45}\b(?:instalar|instalacao|consertar|visita|manutencao|tecnico)\b.{0,35}\b(?:hoje|amanha|agora)\b/.test(q);
}

export function equipmentPurchaseRequest(text:string){
 const q=fold(text);
 const equipment=/\b(?:ar(?:-condicionado| condicionado)?|aparelho|equipamento|split|cassete|piso[- ]teto|portatil|inverter)\b/.test(q);
 const explicit=/\b(?:comprar|compra|vender|vende[m]?|venda|pronta entrega|retirar hoje|em estoque|tem (?:um |algum )?(?:ar|aparelho|split)|qual (?:e )?(?:o )?valor d[oe] (?:um |o )?(?:ar|aparelho|split)|preco d[oe] (?:um |o )?(?:ar|aparelho|split))\b/.test(q);
 const service=/\b(?:manutencao|consertar|conserto|higienizacao|limpeza|reparo|nao gela|nao esta gelando|instalacao|instalar|desinstalacao|retirada do aparelho)\b/.test(q);
 // A service question with no distinct purchase intent is not a product quote.
 if(!equipment||!explicit||service&&!/\b(?:comprar|compra|vender|vende[m]?|venda|pronta entrega|retirar hoje|em estoque)\b/.test(q))return null;
 const capacities=[...new Set([...q.matchAll(/\b(9|12|18|22|24|30|36|48|60)\s*(?:mil|k\b|[. ]?000(?:\s*btu(?:s|\/h)?)?)/g)].map(m=>Number(m[1])*1000))];
 const voltage=[...new Set([...q.matchAll(/\b(110|127|220)\s*(?:v(?:olts?)?\b|(?=sem transformador))/g)].map(m=>m[1]))];
 const form=[...new Set([...q.matchAll(/\b(janela|portatil|split|multi[- ]split|piso[- ]teto|cassete|vrf)\b/g)].map(m=>m[1]))];
 return {capacities,voltage,form,requiresImmediate:/\b(?:pronta entrega|retirar hoje|em estoque|para hoje)\b/.test(q),withoutTransformer:/\bsem transformador\b/.test(q),install:service,askingPrice:/\b(?:preco|valor|quanto|pix|parcelad[oa]|cartao)\b/.test(q)};
}

export function productPurchasePlan(text:string,first:boolean){
 const demand=equipmentPurchaseRequest(text);
 if(!demand)return null;
 const qualified=demand.capacities.length>0||demand.form.length>0||demand.voltage.length>0||demand.requiresImmediate||demand.withoutTransformer||demand.install||demand.askingPrice;
 if(!qualified)return {key:"compra:capacidade",reply:"Você tem alguma capacidade em BTUs em mente ou quer ajuda para escolher o aparelho?",first,handoff:false};
 // Do not invent catalog matches, substitute capacities or say a product is
 // available merely because a listing exists. Preserve every stated requirement.
 const parts:string[]=[];
 if(demand.capacities.length)parts.push(demand.capacities.map(n=>n.toLocaleString("pt-BR")+" BTUs").join(" ou "));
 if(demand.form.length)parts.push(demand.form.join(" ou "));
 if(demand.voltage.length)parts.push(demand.voltage.map(v=>v+" V").join(" ou ")+(demand.withoutTransformer?" sem transformador":""));
 else if(demand.withoutTransformer)parts.push("sem transformador");
 if(demand.requiresImmediate)parts.push("com disponibilidade para retirada imediata");
 const requested=parts.length?" para "+parts.join(", "):"";
 return {key:"compra:conferencia",reply:"Vou pedir à equipe que confira o modelo"+requested+", a disponibilidade e os valores"+(demand.install?", separando aparelho e instalação":"")+". Ainda não tenho essa confirmação.",first,handoff:true};
}

export function isGreetingOnly(text:string){
 return /^(?:oi+|ola+|opa|bom dia|boa tarde|boa noite)(?:[, ]+(?:tudo (?:bem|bom)|como vai))?[.!?\s]*$/.test(fold(text));
}
