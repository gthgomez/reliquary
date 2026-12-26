import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { MAPS } from "../maps.ts";
import { elderhallBase } from "../maps/registry.ts";
import { makeElderhallCandidate } from "../maps/elderhall-candidate.ts";
import { isOccupied } from "./movement.ts";
import { beforePaintedFootprints, withPaintedFootprints } from "./painted-footprints.ts";
import { reachableTiles } from "./reachability.ts";

test("S25 routes distinguish walls, roots and their walkable overhangs", () => {
  const town = makeElderhallCandidate(elderhallBase);
  const forest = withPaintedFootprints(MAPS.wildwood!);
  const road = withPaintedFootprints(MAPS.briar_road!);
  assert.equal(withPaintedFootprints(road), road);
  assert.equal(isOccupied(town, {}, 1, 13), true);
  for (let y = 15; y >= 9; y--) assert.equal(isOccupied(town, {}, 2, y), false);
  assert.equal(withPaintedFootprints(town), town);
  for (const [map, blocked, open] of [
    [road, [[3, 11]], [[3, 10], [3, 12], [2, 11], [4, 11]]],
    [
      town,
      [
        [4, 12],
        [3, 14],
        [1, 2],
        [7, 7],
        [4, 6],
      ],
      [
        [4, 11],
        [2, 14],
        [5, 15],
        [5, 9],
      ],
    ],
    [
      forest,
      [
        [12, 14],
        [14, 15],
        [7, 6],
      ],
      [
        [11, 14],
        [11, 15],
        [10, 6],
        [11, 18],
      ],
    ],
  ] as const) {
    const old = beforePaintedFootprints(map);
    for (const [x, y] of blocked) {
      assert.equal(isOccupied(old, {}, x, y), false, map.id + " must reproduce the old gap");
      assert.equal(isOccupied(map, {}, x, y), true, map.id + " blocks the solid part");
    }
    for (const [x, y] of open) assert.equal(isOccupied(map, {}, x, y), false);
  }
});

test("painting the solid contacts leaves every other reachable tile connected, including corners", () => {
  let corners = 0;
  for (const source of Object.values(MAPS)) {
    const map =
      source.id === "elderhall"
        ? makeElderhallCandidate(elderhallBase)
        : withPaintedFootprints(source);
    const old = beforePaintedFootprints(map);
    const reach = reachableTiles(map, map.spawn, {});
    for (const key of reachableTiles(old, old.spawn, {})) {
      const [x, y] = key.split(",").map(Number) as [number, number];
      if (!isOccupied(map, {}, x, y)) {
        assert.ok(reach.has(key), map.id + " would isolate " + key);
        continue;
      }
      // Ensure the two open flanks of a solid corner remain linked via
      // cardinal steps. An automatic diagonal slide could trigger a warp.
      for (const dx of [-1, 1])
        for (const dy of [-1, 1]) {
          const turn = [
            [x + dx, y],
            [x + dx, y + dy],
            [x, y + dy],
          ];
          if (turn.some(([u, v]) => isOccupied(map, {}, u!, v!))) continue;
          for (const [u, v] of turn) assert.ok(reach.has(u + "," + v), map.id + " corner " + key);
          corners++;
        }
    }
  }
  assert.ok(corners > 0);
});

test("every formerly legal cell blocked by the v5 art update can resume and round-trip", () => {
  // Save parsing imports the build-specific registry at initialization.
  execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import assert from "node:assert/strict";
    import { MAPS } from "./src/game/maps.ts";
    import { parseSave, serializeSave } from "./src/game/save.ts";
    import { isOccupied } from "./src/game/world/movement.ts";
    import { beforePaintedFootprints } from "./src/game/world/painted-footprints.ts";
    import { reachableTiles } from "./src/game/world/reachability.ts";
    let recovered = 0;
    for (const map of Object.values(MAPS)) {
      const old = beforePaintedFootprints(map);
      const reachable = reachableTiles(map, map.spawn, {});
      for (const [y, row] of map.ground.entries()) for (let x = 0; x < row.length; x++) {
        if (isOccupied(old, {}, x, y) || !isOccupied(map, {}, x, y)) continue;
        const source = {version:12, worldRevision:5, playerName:"Rowan", mapId:map.id, x, y, dir:0,
          gold:321, playTime:17, party:[], box:[], inventory:{tonic:2}, flags:{met_maren:true}, seen:{}, caught:{}};
        const save = parseSave(JSON.stringify(source));
        assert.ok(save, map.id + " " + x + "," + y);
        assert.ok(reachable.has(save.x + "," + save.y));
        assert.equal(save.mapId, map.id);
        assert.ok(!map.warps.some(w => w.x === save.x && w.y === save.y));
        assert.equal(save.gold, source.gold);
        assert.equal(serializeSave({...save, x, y}), null, "never write an invalid current location");
        assert.deepEqual(save.inventory, source.inventory);
        assert.deepEqual(save.flags, source.flags);
        assert.deepEqual(parseSave(serializeSave(save)), save);
        recovered++;
      }
    }
    assert.equal(recovered, 207);
  `,
    ],
    { env: { ...process.env, VITE_ELDERHALL_CANDIDATE: "1" } },
  );
});
