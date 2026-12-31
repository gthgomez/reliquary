import assert from "node:assert/strict";
import { test } from "node:test";
import { CINE_RIG, cineLunge } from "./cine-rig.ts";

test("Briar Road preserves the over-the-shoulder composition and contact line on the cut", () => {
  const { idle, side, allyClose, foeClose } = CINE_RIG;
  const near = idle.player;
  const far = idle.foe;
  assert.ok(Math.abs(near.x - 0.235) < 0.01 && Math.abs(near.y - 0.945) < 0.01);
  assert.ok(Math.abs(far.x - 0.68) < 0.01 && Math.abs(far.y - 0.529) < 0.01);
  assert.ok(Math.abs(near.h / far.h - 2.5) < 0.05);
  assert.ok(Math.abs(side.player.y - side.foe.y) < 0.001);
  assert.ok(allyClose.player.h > side.player.h && allyClose.foe.x > 1);
  assert.ok(foeClose.foe.h > side.foe.h && foeClose.player.x < 0);
  for (const view of Object.values(CINE_RIG)) assert.ok(view.player.x < view.foe.x);
});

test("Cael stays between the fighters and upstage on the trial steps", () => {
  const { player, foe, cael } = CINE_RIG.trial;
  assert.ok(player.x < cael.x && cael.x < foe.x);
  assert.ok(cael.y - cael.h > 0 && cael.y < foe.y - foe.h);
  assert.ok(cael.h < foe.h && foe.h < player.h);
});

test("the projected pounce plants at both ends and clears the floor between them", () => {
  assert.deepEqual(cineLunge(-1), { advance: 0, lift: 0 });
  assert.deepEqual(cineLunge(1.5), { advance: 1, lift: 0 });
  assert.deepEqual(cineLunge(Number.NaN), cineLunge(0));
  const apex = cineLunge(0.5);
  assert.ok(apex.lift > 0.06 && apex.lift < 0.1);
  let last = cineLunge(0);
  for (let i = 1; i <= 120; i++) {
    const sample = cineLunge(i / 120);
    assert.ok(sample.advance > last.advance && sample.advance <= 1);
    assert.ok(sample.lift >= 0 && sample.lift <= apex.lift);
    assert.ok(i <= 60 ? sample.lift >= last.lift : sample.lift <= last.lift);
    last = sample;
  }
});
