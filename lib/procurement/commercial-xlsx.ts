type Cell=string|number;
const enc=new TextEncoder();
const xml=(value:unknown)=>String(value??"").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g," ").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&apos;");
const CRC=Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc32(data:Uint8Array){let c=0xffffffff;for(const b of data)c=CRC[(c^b)&255]^(c>>>8);return(c^0xffffffff)>>>0;}
function zip(files:Array<[string,string]>){
 const chunks:Uint8Array[]=[],central:Uint8Array[]=[];let offset=0;
 for(const [name,value] of files){
  const n=enc.encode(name),data=enc.encode(value),crc=crc32(data);
  const local=new Uint8Array(30+n.length),l=new DataView(local.buffer);
  l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(12,33,true);l.setUint32(14,crc,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,n.length,true);local.set(n,30);
  const entry=new Uint8Array(46+n.length),e=new DataView(entry.buffer);
  e.setUint32(0,0x02014b50,true);e.setUint16(4,20,true);e.setUint16(6,20,true);e.setUint16(14,33,true);e.setUint32(16,crc,true);e.setUint32(20,data.length,true);e.setUint32(24,data.length,true);e.setUint16(28,n.length,true);e.setUint32(42,offset,true);entry.set(n,46);
  chunks.push(local,data);central.push(entry);offset+=local.length+data.length;
 }
 const size=central.reduce((sum,entry)=>sum+entry.length,0),end=new Uint8Array(22),e=new DataView(end.buffer);
 e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,size,true);e.setUint32(16,offset,true);
 const result=new Uint8Array(offset+size+22);let pos=0;for(const part of [...chunks,...central,end]){result.set(part,pos);pos+=part.length;}return result;
}
/** Small native XLSX writer for commercial rows; strings are inline, never formulas. */
export function commercialXlsx(rows:Cell[][]){
 if(!rows.length||rows.length>1000||rows.some(row=>row.length>26))throw new Error("Planilha fora dos limites.");
 const sheet=rows.map((row,i)=>`<row r="${i+1}">${row.map((cell,j)=>{const ref=String.fromCharCode(65+j)+(i+1);if(typeof cell==="number"&&Number.isFinite(cell))return `<c r="${ref}" t="n"><v>${cell}</v></c>`;return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(cell)}</t></is></c>`;}).join("")}</row>`).join("");
 return zip([
 ["[Content_Types].xml",'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],
 ["_rels/.rels",'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
 ["xl/workbook.xml",'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Proposta" sheetId="1" r:id="rId1"/></sheets></workbook>'],
 ["xl/_rels/workbook.xml.rels",'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'],
 ["xl/worksheets/sheet1.xml",`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="2" width="15" customWidth="1"/><col min="3" max="3" width="65" customWidth="1"/><col min="4" max="7" width="20" customWidth="1"/></cols><sheetData>${sheet}</sheetData></worksheet>`]
 ]);
}
