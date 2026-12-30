import test from "node:test";
import assert from "node:assert/strict";
import {displayScheduleValue,maskScheduleValue,parseScheduleValue} from "../lib/schedule-field-format.ts";

test("data de janeiro exibida na OS mantém dia e mês brasileiros",()=>{
  const iso="2027-01-05";
  assert.equal(displayScheduleValue(iso,"date"),"05/01/2027");
  assert.equal(maskScheduleValue(iso,"date"),"05/01/2027");
  assert.equal(parseScheduleValue("05/01/2027","date"),iso);
  assert.equal(parseScheduleValue("01/05/2027","date"),"2027-05-01");
});

test("datas e horários inválidos da edição não produzem valor canônico",()=>{
  for(const invalid of ["31/02/2027","29/02/2027","00/01/2027","05/13/2027","05/01/202"]) assert.equal(parseScheduleValue(invalid,"date"),"");
  assert.equal(parseScheduleValue("29/02/2028","date"),"2028-02-29");
  for(const invalid of ["13:60","24:00","09:00 AM","1:00"]) assert.equal(parseScheduleValue(invalid,"time"),"");
  for(const valid of ["00:00","13:00","23:59"]) assert.equal(parseScheduleValue(displayScheduleValue(valid,"time"),"time"),valid);
});
