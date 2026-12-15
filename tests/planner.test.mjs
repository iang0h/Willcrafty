import assert from "node:assert/strict";
import test from "node:test";
import {estimate, calendar, plannerData} from "../planner.js";

test("net value uses sen, ignores blank amounts and flags invalid input",()=>{
  assert.deepEqual(estimate([{category:"Asset",amount:"1.20"},{category:"Debt",amount:"0.30"},{category:"Expense",amount:"0.20"},{}]),[1.2,0.5,0.7]);
  for(const amount of ["-1","1,000","0.001","NaN"]) assert.equal(estimate([{amount}]),null);
});

test("tool state round trips and limits keys",()=>{
  const a=plannerData({letter:"林",digital:[{name:"Provider",password:"omit"}],pets:[null]});
  assert.equal(a.letter,"林");
  assert.equal(a.digital[0].password,undefined);
  assert.deepEqual(plannerData(a),a);
});

test("calendar contains no personal fields and rejects impossible dates",()=>{
  const event=calendar("2028-10-13");
  assert.match(event,/DTSTART;VALUE=DATE:20281013\r\nRRULE:FREQ=YEARLY/);
  assert.throws(()=>calendar("2027-02-30"));
});
