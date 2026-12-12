import test from "node:test";
import assert from "node:assert/strict";
import {commercialXlsx} from "../lib/procurement/commercial-xlsx.ts";
test("native XLSX contains valid stored ZIP parts and numeric commercial cells",()=>{
 const buffer=Buffer.from(commercialXlsx([["Descrição","Preço"],["=1+1 & teste",283.4]]));
 const entries=new Map();let offset=0;
 while(buffer.readUInt32LE(offset)===0x04034b50){
  const size=buffer.readUInt32LE(offset+18),nameSize=buffer.readUInt16LE(offset+26),extraSize=buffer.readUInt16LE(offset+28);
  const name=buffer.subarray(offset+30,offset+30+nameSize).toString();
  const start=offset+30+nameSize+extraSize;
  entries.set(name,buffer.subarray(start,start+size).toString());offset=start+size;
 }
 assert.equal(entries.size,5);
 assert.equal(buffer.readUInt32LE(offset),0x02014b50);
 assert.equal(buffer.readUInt32LE(buffer.length-22),0x06054b50);
 const sheet=entries.get("xl/worksheets/sheet1.xml");
 assert.match(sheet,/t="inlineStr"/);
 assert.match(sheet,/=1\+1 &amp; teste/);
 assert.match(sheet,/<c r="B2" t="n"><v>283.4<\/v><\/c>/);
 assert.ok(!sheet.includes("<f>"));
});
