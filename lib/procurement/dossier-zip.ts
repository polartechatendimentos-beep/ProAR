const enc=new TextEncoder();
const CRC=Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc32(data:Uint8Array){let c=0xffffffff;for(const b of data)c=CRC[(c^b)&255]^(c>>>8);return(c^0xffffffff)>>>0;}
export function dossierZip(files:Array<[string,Uint8Array]>){
 if(!files.length||files.length>100||new Set(files.map(f=>f[0])).size!==files.length||files.some(([name,data])=>!/^\d{3}-[a-zA-Z0-9_-]+\.(pdf|png|jpg)$/.test(name)||!data.length||data.length>10*1024*1024)||files.reduce((sum,f)=>sum+f[1].length,0)>50*1024*1024)throw new Error("Arquivos do dossiê inválidos ou acima do limite.");
 const chunks:Uint8Array[]=[],central:Uint8Array[]=[];let offset=0;
 for(const [name,data] of files){
  const n=enc.encode(name),crc=crc32(data);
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
