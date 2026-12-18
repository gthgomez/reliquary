// Export the same revision as the phone preview, independent of shell defaults.
import { readFileSync, writeFileSync } from "node:fs";
import { drawings } from "../src/game/render/scene-art.generated.ts";
import { registerDrawing } from "../src/game/render/scene-art.ts";
import { isOccupied, DIRS } from "../src/game/world/movement.ts";
import { selectInteractionTarget } from "../src/game/world/interaction.ts";
import { reachableTiles } from "../src/game/world/reachability.ts";
import { isObjectSolidAt, visibleObjects } from "../src/game/world/object-state.ts";
import { beforePaintedFootprints } from "../src/game/world/painted-footprints.ts";

process.env.VITE_ELDERHALL_CANDIDATE = "1";
const { MAPS } = await import("../src/game/maps.ts");
const [out, observations] = process.argv.slice(2);
if (!out) throw Error("Expected an output JSON path");
const flags = {};
const anchors = {
  "elderhall/h_home": [
    [3, 13],
    [4, 12],
  ],
  "elderhall/h_guild": [
    [3, 7],
    [7, 7],
  ],
  "elderhall/t9": [[1, 2]],
  "wildwood/w20": [
    [12, 14],
    [14, 15],
  ],
};
const maps = Object.entries(drawings).map(([id, art]) => {
  const m = MAPS[id];
  const { objects: painted } = registerDrawing(id, art);
  const visible = visibleObjects(m.objects, flags);
  const reachable = Array.from(reachableTiles(m, m.spawn, flags), (key) =>
    key.split(",").map(Number),
  );
  const old = reachableTiles(beforePaintedFootprints(m), m.spawn, flags);
  const cells = m.ground.flatMap((row, y) => Array.from(row, (_, x) => [x, y]));
  const warps = m.warps.map((w) => [w.x, w.y]);
  const approaches = new Map();
  for (const [x, y] of reachable) {
    if (warps.some(([u, v]) => u === x && v === y)) continue;
    for (const [dir, step] of Object.entries(DIRS)) {
      const hit = selectInteractionTarget(
        m.npcs,
        visible,
        x + step.x,
        y + step.y,
        Number(dir),
        flags,
      );
      if (hit?.kind !== "object") continue;
      if (!approaches.has(hit.object)) approaches.set(hit.object, []);
      approaches.get(hit.object).push([x, y]);
    }
  }
  return {
    id,
    width: m.ground[0].length,
    height: m.ground.length,
    tileSize: 32,
    spawn: [m.spawn.x, m.spawn.y],
    blocked: cells.filter(([x, y]) => isOccupied(m, flags, x, y)),
    reachable,
    warps,
    requiredWarps: warps.filter((p) => old.has(p.join(","))),
    objects: visible.map((o) => {
      const v = painted.get(o.id)?.visual;
      return {
        id: o.id,
        solid: cells.filter(([x, y]) => isObjectSolidAt(o, flags, x, y)),
        visual: v ? [v.x, v.y, v.width, v.height] : null,
        requiredSolid: anchors[id + "/" + o.id] ?? [],
        interactive: Boolean(o.interact),
        approaches: approaches.get(o) ?? [],
      };
    }),
  };
});
const occlusions = observations ? JSON.parse(readFileSync(observations, "utf8")) : [];
writeFileSync(out, JSON.stringify({ version: 1, maps, occlusions }) + "\n");
