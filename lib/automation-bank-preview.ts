export type BankRow={date:string;amount:number};
export function validBankRow(v:unknown):v is BankRow{
 if(!v||typeof v!=="object")return false;
 const r=v as Record<string,unknown>;
 return typeof r.date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&Number.isFinite(Date.parse(r.date))&&new Date(r.date).toISOString().slice(0,10)===r.date&&typeof r.amount==="number"&&Number.isFinite(r.amount)&&r.amount!==0&&Math.abs(r.amount)<=1e9&&Math.abs(r.amount*100-Math.round(r.amount*100))<0.0001;
}
// Deliberately narrow layout; never guess which column represents a debit.
export function parseBankCsv(text:string):BankRow[]{
 if(text.length>65536)throw Error("Arquivo acima de 64 KB.");
 const lines=text.replace(/^\uFEFF/,"").split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
 if(lines.shift()?.toLowerCase()!=="data;valor")throw Error("Cabeçalho esperado: data;valor.");
 if(!lines.length||lines.length>100)throw Error("Informe entre 1 e 100 lançamentos por arquivo.");
 return lines.map((line,i)=>{
  const fields=line.split(";");if(fields.length!==2)throw Error("Colunas inválidas na linha "+(i+2)+".");
  let d=fields[0].trim();const a=fields[1].trim();
  if(/^\d{2}\/\d{2}\/\d{4}$/.test(d))d=d.split("/").reverse().join("-");
  if(!/^-?\d{1,10}(?:[,.]\d{1,2})?$/.test(a))throw Error("Valor inválido na linha "+(i+2)+".");
  const row={date:d,amount:Number(a.replace(",","."))};
  if(!validBankRow(row))throw Error("Data ou valor inválido na linha "+(i+2)+".");
  return row;
 });
}
export type BankCandidate={movement_id:string;title:string;movement_date:string;amount:number|string};
export type PreviewLine={line_no:number;candidates:BankCandidate[]};
export function classifyBatch(lines:PreviewLine[]){
 const limited=lines.some(line=>line.candidates.length>50);
 const counts=new Map<string,number>();
 for(const line of lines)for(const candidate of line.candidates)counts.set(candidate.movement_id,(counts.get(candidate.movement_id)??0)+1);
 return lines.map(line=>({...line,status:line.candidates.length===0?"none":!limited&&line.candidates.length===1&&counts.get(line.candidates[0].movement_id)===1?"unique":"ambiguous"}));
}

export function bankEvidenceMatches(row:unknown,movement:{kind?:unknown;createdAt?:unknown;signedValue?:unknown}):boolean{
 if(!validBankRow(row)||!["Baixa","Estorno"].includes(String(movement.kind))||typeof movement.signedValue!=="number"||!Number.isFinite(movement.signedValue)||typeof movement.createdAt!=="string")return false;
 const recorded=movement.createdAt.slice(0,10);
 if(!validBankRow({date:recorded,amount:row.amount}))return false;
 return Math.round(movement.signedValue*100)===Math.round(row.amount*100)&&Math.abs(Date.parse(recorded)-Date.parse(row.date))<=2*86400000;
}
export function bankReference(value:unknown):string|null{
 if(typeof value!=="string")return null;
 const clean=value.trim();
 return clean.length>=3&&clean.length<=200&&!/[\x00-\x1f\x7f]/.test(clean)?clean:null;
}
