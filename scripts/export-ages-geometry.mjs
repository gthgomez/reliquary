#!/usr/bin/env node
/**
 * Export an AGES geometry snapshot using Reliquary's existing runtime.
 * node --experimental-strip-types scripts/export-ages-geometry.mjs --map elderhall
 * node --experimental-strip-types scripts/export-ages-geometry.mjs --all --out /tmp/scene-geometry
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { validateElderhallPack } from "./elderhall-pack.mjs";
import { elderhallVisualGeometry } from "./elderhall-release.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const usage = [
  "Usage: node --experimental-strip-types scripts/export-ages-geometry.mjs",
  "  --map ID [--minute N] [--flag ID ...] [--world-revision 2|5]",
  "  --all --out DIRECTORY [--minute N] [--flag ID ...] [--world-revision 2|5]",
].join("\n");

function options() {
  const { values } = parseArgs({
    options: {
      map: { type: "string" },
      all: { type: "boolean" },
      out: { type: "string" },
      minute: { type: "string" },
      flag: { type: "string", multiple: true },
      "world-revision": { type: "string" },
      help: { type: "boolean" },
    },
  });
  if (values.help) return values;
  if (Boolean(values.map) === Boolean(values.all) || (values.all && !values.out)) {
    throw new Error("Specify one map or use --all with an output directory");
  }
  const minute = values.minute === undefined ? undefined : Number(values.minute);
  if (minute !== undefined && (!/^\d+$/.test(values.minute) || !Number.isSafeInteger(minute))) {
    throw new Error("--minute needs a nonnegative, safe integer");
  }
  const flags = [...new Set(values.flag)].sort();
  if (flags.some((flag) => !/^[A-Za-z0-9_-]+$/.test(flag))) {
    throw new Error("--flag needs a valid flag identifier");
  }
  const approved = JSON.parse(
    readFileSync(join(root, "scripts/elderhall-release.json"), "utf8"),
  ).revision;
  const worldRevision =
    values["world-revision"] === undefined ? approved : Number(values["world-revision"]);
  if (worldRevision !== 2 && worldRevision !== 5)
    throw new Error("--world-revision must be 2 or 5");
  return { ...values, worldRevision, minute, flags };
}

function revisionInfo() {
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  return {
    revision: git("rev-parse", "HEAD"),
    geometry_source_dirty: Boolean(
      git(
        "status",
        "--porcelain",
        "--untracked-files=all",
        "--",
        "src/game",
        "assets/elderhall-candidate",
        "scripts/elderhall-release.json",
      ),
    ),
  };
}

async function loadRuntime(worldRevision) {
  // Bind the same map revision and artwork metadata that the public Vite
  // entry point compiles in. Node's fixture geometry covers unit tests only.
  globalThis.__PUBLIC_ELDERHALL_WORLD_REVISION__ = worldRevision;
  globalThis.__ELDERHALL_GEOMETRY__ =
    worldRevision === 5
      ? elderhallVisualGeometry(validateElderhallPack(join(root, "assets/elderhall-candidate")))
      : {};
  const modules = await Promise.all([
    import("../src/game/engine.ts"),
    import("../src/game/maps.ts"),
    import("../src/game/world/movement.ts"),
    import("../src/game/world/object-state.ts"),
    import("../src/game/world/interaction.ts"),
    import("../src/game/world/interactions.ts"),
    import("../src/game/world/npc-presence.ts"),
    import("../src/game/world/encounters.ts"),
    import("../src/game/world/elderhall-revisited.ts"),
    import("../src/game/world/world-time.ts"),
    import("../src/game/render/world-actors.ts"),
    import("../src/game/render/elderhall-visual.ts"),
    import("../src/game/encounters.ts"),
  ]);
  return Object.assign({}, ...modules);
}

function cellRows(width, height, occupied) {
  return Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => (occupied(x, y) ? "#" : ".")).join(""),
  );
}

function exportScene(game, map, source, runtime) {
  const {
    TILE,
    GROUND_TILE,
    BLOCKED,
    MAPS,
    DIRS,
    FIXED_ENCOUNTERS,
    SPECIAL_INTERACTIONS,
    WARP_TABLE,
    isOccupied,
    visibleObjects,
    isObjectSolidAt,
    isNpcPresent,
    objectInteractTile,
    selectInteractionTarget,
    elderhallCandidateObject,
    resolveWorldPropLayout,
    encounterAt,
    elderhallNightEncounterAt,
    HOLLOWMERE_NIGHT_GRASS,
  } = runtime;
  const { flags, worldMinutes } = game;
  const width = map.ground[0].length;
  const height = map.ground.length;
  const cells = map.ground.flatMap((row, y) => [...row].map((_, x) => [x, y]));
  const terrainTypes = Object.fromEntries(
    [...new Set(map.ground.join(""))].sort().map((symbol) => {
      if (!GROUND_TILE[symbol]) throw new Error(`Unmapped terrain ${symbol} in ${map.id}`);
      return [symbol, { id: GROUND_TILE[symbol], blocked: BLOCKED.has(symbol) }];
    }),
  );
  const staticMap = { ...map, npcs: [] };
  const shownObjects = visibleObjects(map.objects, flags);
  const npcs = map.npcs.filter((npc) => isNpcPresent(npc, flags));
  const paths = new Set(map.overgrownPaths?.map(({ x, y }) => `${x},${y}`));
  const encountersFor = (x, y) =>
    elderhallNightEncounterAt(map.id, x, y, worldMinutes) ?? encounterAt(map, x, y);
  const encounterRegions = (map.encounterRegions ?? []).map(({ x, y, w, h, ...region }) => ({
    ...region,
    bounds: [x, y, w, h],
  }));
  const { x: nightX, y: nightY, w: nightW, h: nightH } = HOLLOWMERE_NIGHT_GRASS;
  const villageWildlife = elderhallNightEncounterAt(map.id, nightX, nightY, worldMinutes);
  if (villageWildlife)
    encounterRegions.unshift({
      id: "night_verge",
      bounds: [nightX, nightY, nightW, nightH],
      ...villageWildlife,
    });

  function destination(to, x, y) {
    if (!MAPS[to]?.ground[y]?.[x])
      throw new Error(`Invalid transition from ${map.id} to ${to} at ${x},${y}`);
    return { map_id: to, cell: [x, y] };
  }

  const transitions = map.warps.map(({ x, y, to, tx, ty, dir }) => ({
    id: `warp_${x}_${y}`,
    kind: "exit",
    cells: [[x, y]],
    destination: destination(to, tx, ty),
    ...(dir === undefined ? {} : { arrival_direction: DIRS[dir].name }),
    ...(to === "briar_road" || (map.id === "elderhall" && y === 0)
      ? { required_flag: "starter" }
      : {}),
  }));
  const interactions = [];
  const objects = shownObjects.map((object) => {
    const { id, sprite, x, y, w, h, interact, interactDirections, autoEnter } = object;
    const art = elderhallCandidateObject(map.id, object, source.world_revision === 5);
    const layout = resolveWorldPropLayout(art, TILE);
    if (interact) {
      const targets = cells.filter(([cx, cy]) => objectInteractTile(object, cx, cy));
      if (!targets.length) throw new Error(`Object ${id} in ${map.id} has no interaction cells`);
      const approaches = targets.flatMap(([cx, cy]) =>
        Object.entries(DIRS).flatMap(([dir, facing]) => {
          const from = [cx - facing.x, cy - facing.y];
          if (isOccupied(map, flags, ...from)) return [];
          const target = selectInteractionTarget(
            map.npcs,
            shownObjects,
            cx,
            cy,
            Number(dir),
            flags,
          );
          return target?.kind === "object" && target.object.id === id
            ? [{ cell: from, facing: facing.name }]
            : [];
        }),
      );
      const warp = WARP_TABLE[interact];
      const special = Object.hasOwn(SPECIAL_INTERACTIONS, interact)
        ? SPECIAL_INTERACTIONS[interact]
        : null;
      interactions.push({
        id,
        kind: warp ? "transition" : (special?.kind ?? "object"),
        interaction_id: interact,
        cells: targets,
        approaches,
        ...(special?.kind === "encounter" ? { encounter_id: special.encounterId } : {}),
      });
      if (warp)
        transitions.push({
          id,
          kind: interact.startsWith("exit_") ? "exit" : "entrance",
          cells: targets,
          destination: destination(warp.to, warp.x, warp.y),
          auto_enter: Boolean(autoEnter),
          ...(interactDirections
            ? { directions: interactDirections.map((dir) => DIRS[dir].name) }
            : {}),
          ...(warp.gate ? { required_flag: warp.gate.flag } : {}),
        });
    }
    return {
      id,
      sprite: art.sprite,
      source_sprite: sprite,
      bounds: [x, y, w, h],
      ground_anchor: [
        (layout.x + layout.width * (art.visual?.anchorX ?? 0.5)) / TILE,
        layout.baseline / TILE,
      ],
      visual_bounds: [layout.x / TILE, layout.y / TILE, layout.width / TILE, layout.height / TILE],
      collision_cells: cells.filter(([cx, cy]) => isObjectSolidAt(object, flags, cx, cy)),
    };
  });
  for (const npc of npcs)
    interactions.push({
      id: `npc_${npc.id}`,
      kind: "npc",
      interaction_id: npc.talk,
      cells: [[npc.x, npc.y]],
    });

  return {
    schema_version: "ages.scene-geometry/1",
    map: { id: map.id, name: map.name, region: map.region },
    source,
    dimensions: { width, height },
    tile_size: { width: TILE, height: TILE },
    terrain: { rows: map.ground, types: terrainTypes },
    static_collision: cellRows(width, height, (x, y) => isOccupied(staticMap, flags, x, y)),
    collision: cellRows(width, height, (x, y) => game.occupied(x, y)),
    spawn: [map.spawn.x, map.spawn.y],
    paths: cells.filter(([x, y]) => "pc=".includes(map.ground[y][x]) || paths.has(`${x},${y}`)),
    objects,
    npcs: npcs.map(({ id, sprite, x, y, name, animation, requiredFlags, excludedFlags }) => ({
      id,
      sprite,
      name,
      cell: [x, y],
      ground_anchor: [x + 0.5, y + 1],
      animation,
      required_flags: requiredFlags,
      excluded_flags: excludedFlags,
    })),
    transitions,
    interactions,
    encounter_regions: encounterRegions,
    encounter_cells: cells.filter(([x, y]) => {
      const encounter = encountersFor(x, y);
      return encounter?.rate > 0 && encounter.encounters.length > 0;
    }),
    fixed_encounters: Object.values(FIXED_ENCOUNTERS).filter(
      (encounter) => encounter.mapId === map.id,
    ),
    decorations: (map.decorations ?? []).map(({ x, y, w, h, ...decoration }, index) => ({
      id: `decoration_${index}`,
      bounds: [x, y, w, h],
      ...decoration,
    })),
  };
}

async function main() {
  const args = options();
  if (args.help) {
    console.log(usage);
    return;
  }
  const runtime = await loadRuntime(args.worldRevision);
  const ids = args.all ? Object.keys(runtime.MAPS).sort() : [args.map];
  for (const id of ids) {
    if (!Object.hasOwn(runtime.MAPS, id)) throw new Error(`Unknown map: ${id}`);
  }
  const worldMinutes = args.minute ?? runtime.INITIAL_WORLD_MINUTES;
  const source = {
    ...revisionInfo(),
    adapter: "reliquary",
    world_revision: args.worldRevision,
    world_minutes: worldMinutes,
    enabled_flags: args.flags,
  };
  const game = new runtime.ReliquaryGame({ readOnlySaveSource: { getItem: () => null } });
  game.worldMinutes = worldMinutes;
  game.flags = Object.fromEntries(args.flags.map((flag) => [flag, true]));
  const snapshots = ids.map((id) => {
    game.mapId = id;
    // TypeScript's private helpers remain callable in the Node exporter.
    // Read the actual resolved map and collision without loading or saving a journey.
    return exportScene(game, game.map(), source, runtime);
  });
  if (!args.out) {
    console.log(JSON.stringify(snapshots[0], null, 2));
    return;
  }
  const out = resolve(args.out);
  for (const publishedTree of ["public", "dist", ".vercel"]) {
    const descendant = relative(join(root, publishedTree), out);
    if (!isAbsolute(descendant) && !descendant.startsWith("..")) {
      throw new Error(`Choose an export directory outside ${publishedTree}`);
    }
  }
  mkdirSync(out, { recursive: true, mode: 0o700 });
  for (const snapshot of snapshots) {
    writeFileSync(join(out, `${snapshot.map.id}.json`), JSON.stringify(snapshot, null, 2) + "\n", {
      mode: 0o600,
    });
  }
  console.log(`Exported ${snapshots.length} geometry snapshot(s) to ${out}`);
}

main().catch((error) => {
  console.error(`[ages-geometry] ${error.message}`);
  process.exitCode = 1;
});
