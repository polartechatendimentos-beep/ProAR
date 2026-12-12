export type DeclarationTemplate={title:string;template:string;complete:boolean;page:number|null;excerpt:string};
export type DeclarationFields={RAZAO_SOCIAL:string;CNPJ:string;REPRESENTANTE:string;PROCESSO:string;ORGAO:string;LOCAL_DATA:string};
export function fillDeclaration(template:string,fields:DeclarationFields){
 return template.replace(/\[\[(RAZAO_SOCIAL|CNPJ|REPRESENTANTE|PROCESSO|ORGAO|LOCAL_DATA)\]\]/g,(original,key:keyof DeclarationFields)=>fields[key]?.trim()||original);
}
export function declarationReady(input:{title:string;text:string;source:string;fields:DeclarationFields;confirmed:boolean}){
 return input.confirmed&&input.title.trim().length>0&&input.text.trim().length>0&&input.text.length<=20000&&input.source.trim().length>0&&input.fields.RAZAO_SOCIAL.trim().length>0&&/^\d{14}$/.test(input.fields.CNPJ.replace(/\D/g,""))&&input.fields.PROCESSO.trim().length>0&&input.fields.ORGAO.trim().length>0&&input.fields.REPRESENTANTE.trim().length>0&&input.fields.LOCAL_DATA.trim().length>0&&!/\[\[[^\]]+\]\]/.test(input.text);
}
