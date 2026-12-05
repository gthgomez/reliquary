import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const exporter = fileURLToPath(new URL("./export-ages-geometry.mjs", import.meta.url));
const argsFor = (...args) => ["--experimental-strip-types", exporter, ...args];
const exportMap = (...args) =>
  JSON.parse(execFileSync(process.execPath, argsFor(...args), { encoding: "utf8" }));

test("Elderhall geometry preserves the revision-5 arch and cottage doorway", () => {
  const elderhall = exportMap("--map", "elderhall", "--world-revision", "5");
  assert.equal(elderhall.schema_version, "ages.scene-geometry/1");
  assert.equal(elderhall.source.world_revision, 5);
  assert.deepEqual(elderhall.tile_size, { width: 32, height: 32 });
  const gate = elderhall.objects.find(({ id }) => id === "north_gate_candidate");
  assert.deepEqual(gate.collision_cells, [
    [9, 6],
    [12, 6],
  ]);
  assert.equal(elderhall.static_collision[6].slice(9, 13), "#..#");
  assert.deepEqual(gate.ground_anchor, [11, 6.25]);
  assert.deepEqual(
    elderhall.transitions.find(({ id }) => id === "h_home"),
    {
      id: "h_home",
      kind: "entrance",
      cells: [[5, 14]],
      destination: { map_id: "home", cell: [5, 6] },
      auto_enter: true,
      directions: ["up"],
    },
  );
  const legacy = exportMap("--map", "elderhall", "--world-revision", "2");
  assert.ok(!legacy.objects.some(({ id }) => id === gate.id));
  assert.deepEqual(legacy.transitions.find(({ id }) => id === "h_home").cells, [[4, 14]]);
});

test("snapshot captures current and imminent NPC blocking, nocturnal encounters, and flags", () => {
  const twilight = exportMap("--map", "elderhall", "--minute", "1079");
  const night = exportMap("--map", "elderhall", "--minute", "1080");
  assert.ok(!twilight.npcs.some(({ id }) => id === "tallow"));
  assert.equal(twilight.static_collision[12][18], ".");
  assert.equal(twilight.collision[12][18], "#", "a step cannot commit onto a just-arriving NPC");
  assert.deepEqual(night.npcs.find(({ id }) => id === "tallow").ground_anchor, [18.5, 13]);
  assert.ok(night.encounter_regions.some(({ id }) => id === "night_verge"));
  const pool = exportMap("--map", "crownpool", "--flag", "defeated_slime_king");
  assert.ok(pool.objects.some(({ id }) => id === "crownpool_echo"));
  assert.ok(!pool.objects.some(({ id }) => id === "slime_king_statue"));
  assert.deepEqual(pool.source.enabled_flags, ["defeated_slime_king"]);
});

test("all registered maps export without modifying source and every transition destination resolves", async (t) => {
  const out = mkdtempSync(join(tmpdir(), "reliquary-ages-"));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  execFileSync(process.execPath, argsFor("--all", "--out", out));
  const maps = new Map(
    readdirSync(out).map((file) => {
      const scene = JSON.parse(readFileSync(join(out, file), "utf8"));
      return [scene.map.id, scene];
    }),
  );
  const registry = await import("../src/game/maps.ts");
  assert.deepEqual([...maps.keys()].sort(), Object.keys(registry.MAPS).sort());
  for (const { dimensions, transitions, terrain, collision } of maps.values()) {
    assert.equal(terrain.rows.length, dimensions.height);
    assert.ok(collision.every((row) => row.length === dimensions.width));
    for (const { destination } of transitions) {
      const target = maps.get(destination.map_id);
      const [x, y] = destination.cell;
      assert.ok(target.terrain.rows[y]?.[x]);
    }
  }
  const missing = spawnSync(process.execPath, argsFor("--map", "missing"), { encoding: "utf8" });
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /Unknown map: missing/);
});
