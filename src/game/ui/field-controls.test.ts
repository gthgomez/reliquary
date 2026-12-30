import { test } from "node:test";
import assert from "node:assert/strict";
import { readControls, changeControl, FIELD_DEFAULT, fieldControls, canSkipFieldPaint, subscribeControls } from "./field-controls.ts";
test("controls ignore malformed values and a storage denial", () => {
  for (const input of ["{","null",'{"singleStep":"true","rightHand":42}']) {
    assert.deepEqual(readControls({getItem:()=>input}),FIELD_DEFAULT);
  }
  assert.deepEqual(readControls({getItem:()=>{throw new Error("Unavailable");}}),FIELD_DEFAULT);
  assert.deepEqual(readControls({getItem:()=>'{"singleStep":true,"rightHand":true}'}),{...FIELD_DEFAULT,singleStep:true,rightHand:true});
});
test("field controls update mounted layouts without touching the journey", () => {
  let changes=0;
  const stop = subscribeControls(()=>{changes++;});
  changeControl("singleStep",true);
  assert.equal(fieldControls().singleStep,true);
  stop();
  changeControl("singleStep",false);
  assert.equal(changes,1);
});
test("idle paint savings never delay a movement tick or first frame", () => {
  assert.equal(canSkipFieldPaint(22,5,true,false),true);
  assert.equal(canSkipFieldPaint(22,5,true,true),false);
  assert.equal(canSkipFieldPaint(22,5,false,false),false);
  assert.equal(canSkipFieldPaint(22,-1,true,false),false);
  assert.equal(canSkipFieldPaint(72,5,true,false),false);
});
