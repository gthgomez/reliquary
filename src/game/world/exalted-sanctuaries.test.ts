import assert from "node:assert/strict";
import test from "node:test";
import { FIXED_ENCOUNTERS } from "../encounters.ts";
import { MAPS } from "../maps.ts";
import { SPECIES } from "../content.ts";
import { GROUND_TILE } from "./tiles.ts";
import { isOccupied } from "./movement.ts";
import { reachableTiles } from "./reachability.ts";
import { SPECIAL_INTERACTIONS, WARP_TABLE } from "./interactions.ts";

test("both sanctuary landmarks have a reachable entrance, clue, challenge and return", () => {
  for (const site of [
    { parent: "ashenbarrow", entry: "enter_cairn_vault", room: "cairn_vault", clue: "cairn_inscription", trial: "cairnmaw_trial" },
    { parent: "crownpool", entry: "enter_meridian_well", room: "meridian_well", clue: "meridian_inscription", trial: "vesperion_trial" },
  ]) {
    const parent = MAPS[site.parent];
    const room = MAPS[site.room];
    assert.ok(room.ground.every((row) => [...row].every((symbol) => Object.hasOwn(GROUND_TILE, symbol))));
    const entry = parent.objects.find((object) => object.interact === site.entry)!;
    const reachableParent = reachableTiles(parent, parent.spawn, { trial: true, defeated_slime_king: true });
    assert.ok(entry && reachableParent.has(`${entry.x},${entry.y + 1}`));
    assert.deepEqual(WARP_TABLE[site.entry], { to: room.id, ...room.spawn });
    const reachableRoom = reachableTiles(room, room.spawn, {});
    for (const action of [site.clue, site.trial]) {
      const obj = room.objects.find((o) => o.interact === action)!;
      assert.ok(obj && isOccupied(room, {}, obj.x, obj.y + obj.h - 1));
      assert.ok(reachableRoom.has(`${obj.x},${obj.y + obj.h}`));
      assert.ok(SPECIAL_INTERACTIONS[action]);
    }
    const [exit] = room.warps;
    assert.equal(exit.to, parent.id);
    assert.ok(reachableRoom.has(`${exit.x},${exit.y}`));
    assert.ok(!isOccupied(parent, {}, exit.tx, exit.ty));
  }
});

test("exalted encounters have fixed levels, a retry, and a unique pact opportunity", () => {
  const sn = FIXED_ENCOUNTERS.cairnmaw_trial;
  const star = FIXED_ENCOUNTERS.vesperion_trial;
  for (const trial of [sn, star]) {
    assert.ok(trial.repeatable && trial.canBind && trial.uniqueBinding && trial.canFlee);
    assert.ok(trial.requiredFlags.includes("trial"));
    assert.equal(trial.foes.length, 1);
    assert.notEqual(SPECIES[trial.foes[0].speciesId].collection, "legend");
  }
  assert.ok(star.requiresNight);
  assert.ok(star.requiredFlags.includes(sn.onceFlag));
});
