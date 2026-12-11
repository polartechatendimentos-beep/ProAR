export const reviewWindows=[30,90,365] as const;
export const communicationChannels=["whatsapp","email","phone"] as const;
export type CommunicationChannel=typeof communicationChannels[number];
export type CommunicationPurpose="feedback"|"recovery";
const id=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=200&&v.trim()===v&&!/[\x00-\x1f\x7f]/.test(v);
export function parseCommunicationReview(input:unknown){
 if(!input||typeof input!=="object"||Array.isArray(input))throw Error("Solicitação inválida.");
 const v=input as Record<string,unknown>;
 if(Object.keys(v).some(k=>!["sourceId","customerId","purpose","channel","confirmed"].includes(k))||!id(v.sourceId)||!id(v.customerId)||(v.purpose!=="feedback"&&v.purpose!=="recovery")||!communicationChannels.includes(v.channel as CommunicationChannel)||v.confirmed!==true)throw Error("Confirme a conferência do cliente e do canal autorizado.");
 return {sourceId:v.sourceId,customerId:v.customerId,purpose:v.purpose as CommunicationPurpose,channel:v.channel as CommunicationChannel};
}
export function communicationReviewDraft(purpose:CommunicationPurpose,channel:CommunicationChannel){
 const message=purpose==="feedback"?"Olá! Gostaríamos de saber como foi sua experiência com nosso atendimento. Você poderia avaliar o serviço de 1 a 5, sendo 1 insatisfeito e 5 muito satisfeito? Sua opinião nos ajuda a melhorar. Obrigado!":"Olá! Gostaríamos de entender melhor sua experiência com nosso atendimento. Se puder nos contar o que precisa ser melhorado, vamos analisar o caso com nossa equipe e retornar com os próximos passos. Obrigado pela oportunidade de melhorar.";
 if(channel==="email")return {subject:purpose==="feedback"?"Avaliação do nosso atendimento":"Acompanhamento do atendimento",message};
 if(channel==="phone")return {subject:null,message:"Roteiro de ligação: confirme se é o momento adequado para conversar e se está falando com o cliente correto. "+message+" Registre apenas o que foi efetivamente informado."};
 return {subject:null,message};
}
