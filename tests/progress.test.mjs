import test from "node:test";
import assert from "node:assert/strict";
import { milestoneProgress, shiftDay } from "../js/progress.js";

const day = i => shiftDay("2024-02-15", i - 1);
const marks = (uid, n) => Array.from({length:n}, (_, i) => ({uid, date:day(i+1), done:true}));
const progress = (a,b,d) => milestoneProgress([...marks("b",b), ...marks("a",a)], day(d), ["a","b"]);

test("decide only after midnight, preserve totals and count reset-day marks", () => {
  assert.equal(progress(15,14,15).result,null);
  const reset = progress(16,14,16);
  assert.deepEqual(reset.result,{uid:"a",target:15});
  assert.equal(reset.days.get("a").size,16);
  assert.deepEqual([...reset.counts.values()],[1,0]);
  assert.equal(progress(16,14,17).result,null);
  assert.equal(progress(14,15,16).result.uid,"b");
});
test("same-day ties extend in steps of 15 until a sole finish", () => {
  for (const target of [15,30,45,60]) {
    const tie = progress(target,target,target+1);
    assert.equal(tie.result,null);
    assert.equal(tie.target,target+15);
    assert.equal(tie.counts.get("b"),target);
    const win = progress(target-1,target,target+1);
    assert.deepEqual(win.result,{uid:"b",target});
    assert.equal(win.target,15);
  }
});
test("gaps, multiple rounds, duplicates, future dates and leap days", () => {
  assert.equal(day(15),"2024-02-29");
  assert.equal(progress(30,0,31).result.target,15);
  const data = marks("a",17);
  data.splice(1,1);
  const state = milestoneProgress([...data,data[0]],day(16),["a","b"]);
  assert.equal(state.counts.get("a"),15);
  assert.equal(state.days.get("a").size,15);
  assert.equal(state.result,null);
});
