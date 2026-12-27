/** Explicit dissatisfaction or repeated failed paid service. Do not treat
 * ordinary fault description, question or a positive evaluation as a complaint. */
export function complaintIntent(text:string){
 const q=String(text||"").normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().trim();
 if(!q||q.length>3000)return false;
 if(/^(?:nao tenho reclamacoes?|sem reclamacoes?|nenhuma reclamacao|tudo (?:certo|otimo|perfeito))[.!\s]*$/.test(q))return false;
 return /\b(?:quero reclamar|quero (?:fazer|registrar) (?:uma )?reclamacao|estou (?:muito )?insatisfeit[oa]|atendimento (?:pessimo|horrivel|ruim)|servico (?:mal feito|pessimo|horrivel)|nao resolveram (?:o |meu )?problema|o servico nao resolveu|paguei e nao (?:resolveu|funcionou)|ninguem me responde|ja reclamei|estou (?:muito )?(?:indignad[oa]|irritad[oa])|quero (?:meu dinheiro de volta|reembolso))\b/.test(q);
}
export const complaintReply="Sinto muito que o atendimento não tenha resolvido a situação. Vou encaminhar seu relato para a equipe conferir com prioridade. Não vou abrir outra OS ou prometer um novo prazo sem essa conferência.";
