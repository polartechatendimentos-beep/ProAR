/** Conservative Portuguese intent normalization. The result is for routing
 * and question matching only; never replace the stored message, customer name,
 * address, model, serial number, payment data or exact error code.
 * Avoid edit-distance guesses (especially between brand/model/code tokens). */
export function normalizeAttendanceIntent(text:string){
 const folded=text.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLocaleLowerCase("pt-BR").trim();
 return folded
  // "n" alone is ambiguous; expand only before an explicit conversational verb.
  .replace(/\b(?:n|nn|naum)\s+(?=(?:ta|esta|gela|esfria|liga|desliga|refrigera|funciona|sai|quero|desejo|manda|mande|envie|receber|sei|tem|tenho|consigo|aparece|mostra|preciso|e|foi)\b)/g,"nao ")
  .replace(/\b(?:n|nn|naum)\s+(?=me\s+(?:mande|manda|envie|envia)\b)/g,"nao ")
  .replace(/\b(?:num)\s+(?=(?:gela|liga|funciona|esfria|refrigera)\b)/g,"nao ")
  .replace(/\b(?:ta|tah)\s+(?=(?:gelando|vazando|pingando|desarmando|congelando|fazendo|funcionando|queimando)\b)/g,"esta ")
  .replace(/\b(?:qto|qnto)\s+(?=(?:custa|fica|sai|e|valor|preco)\b)/g,"quanto ")
  .replace(/\b(?:orcamento|orsamento|orcameto|orçamento)\b/g,"orcamento")
  .replace(/\b(?:higienizacao|higienisacao|higienizaçao|higienisazao)\b/g,"higienizacao")
  .replace(/\b(?:instalacao|instalassao|instalaçao|intalacao)\b/g,"instalacao")
  .replace(/\b(?:disjuntor|disjutor|dijuntor|disjuntô)\b/g,"disjuntor")
  .replace(/\b(?:faisca|faizca)\b/g,"faisca")
  .replace(/\b(?:fumaca|fumassa)\b/g,"fumaca")
  .replace(/\b(?:nao|não)\s+(?:ta|tah|esta)\s+gelando\b/g,"nao esta gelando");
}
