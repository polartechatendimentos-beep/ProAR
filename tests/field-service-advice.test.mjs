import test from "node:test";
import assert from "node:assert/strict";
import {FIELD_ADVICE_KEYS,parseFieldAdviceMetrics} from "../lib/field-service-advice.ts";
const valid=Object.fromEntries(FIELD_ADVICE_KEYS.map(k=>[k,1]));
test("copilot aceita somente as dez contagens permitidas",()=>{assert.deepEqual(parseFieldAdviceMetrics(valid),valid);assert.throws(()=>parseFieldAdviceMetrics({...valid,name:"Cliente"}));assert.throws(()=>parseFieldAdviceMetrics({...valid,plannedMinutes:-1}));assert.throws(()=>parseFieldAdviceMetrics({...valid,activeStaff:"1"}));assert.throws(()=>parseFieldAdviceMetrics({}));});
