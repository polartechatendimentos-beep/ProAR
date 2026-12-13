export type PncpFileReference={cnpj:string;year:number;sequence:number;document:number};
export function pncpFileUrl(value:unknown):string{
 if(!value||typeof value!=="object")throw new Error("Identificação do documento inválida.");
 const ref=value as Partial<PncpFileReference>;
 if(typeof ref.cnpj!=="string"||!/^\d{14}$/.test(ref.cnpj)||!Number.isInteger(ref.year)||ref.year!<2000||ref.year!>2100||!Number.isSafeInteger(ref.sequence)||ref.sequence!<1||!Number.isSafeInteger(ref.document)||ref.document!<1)throw new Error("Identificação do documento inválida.");
 return `https://pncp.gov.br/api/pncp/v1/orgaos/${ref.cnpj}/compras/${ref.year}/${ref.sequence}/arquivos/${ref.document}`;
}
export async function readPncpPdf(ref:unknown,maxBytes:number,fetcher:typeof fetch=fetch):Promise<Buffer>{
 const response=await fetcher(pncpFileUrl(ref),{headers:{Accept:"application/pdf"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw new Error("O PNCP não disponibilizou este documento. Faça o download manual.");
 if(Number(response.headers.get("content-length"))>maxBytes)throw new Error("O PDF excede o limite de 8 MB.");
 const reader=response.body?.getReader();if(!reader)throw new Error("Documento sem conteúdo.");
 const chunks:Uint8Array[]=[];let size=0;
 try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>maxBytes)throw new Error("O PDF excede o limite de 8 MB.");chunks.push(part.value);}}
 finally{await reader.cancel().catch(()=>{});}
 const pdf=Buffer.concat(chunks);
 if(pdf.subarray(0,5).toString("ascii")!=="%PDF-")throw new Error("O anexo não é um PDF válido; consulte o documento original.");
 return pdf;
}
