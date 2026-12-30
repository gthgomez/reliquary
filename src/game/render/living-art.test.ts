import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { collectGameAssets, isElderhallCandidateBuild } from "../assets.ts";
import { ITEMS, SPECIES } from "../content.ts";
import { MAPS } from "../maps.ts";
import { chosenStarter, isObjectSolidAt, starterPactFlag, visibleObjects } from "../world/object-state.ts";
import { withElderhallRevisited } from "../world/elderhall-revisited.ts";
import { BRIAR_SITES, withBriarHabitats } from "../world/briar-habitats.ts";
import { withMirefenLanterns } from "../world/mirefen-lanterns.ts";
import { drawings } from "./scene-art.generated.ts";
import { studies } from "./pose-art.generated.ts";
import { familyKeys, fieldCreature, lookFor, poseAt, poseFrame } from "./pose-art.ts";
import { landscapeKeys, stageRect } from "./landscape.ts";
import { resolvePlayerScreenFootprint } from "./world-actors.ts";
import { paintPlaced, alignRoomExterior, partBoughs, paintNorthEdge, panoramaFor, campLookAhead, clearingCameraX, springHeadroom, drawingKeys, elderhallLookAhead, groveLookAhead, overhangRevealBottom, readyDrawing, registerDrawing, sceneLight, sceneLightSheet, sceneNight, surroundFor } from "./scene-art.ts";
import { nightWashAlpha } from "../world/world-time.ts";

const sum = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const read = (name: string) => JSON.parse(readFileSync("assets/living-world/" + name + "-digests.json", "utf8"));
const files = (folder: string) => readdirSync("public/game/" + folder).map(name => "/game/" + folder + "/" + name);
type Receipt = {size: number[]; sha256: string; rgba: string; bytes?: number };
const entries = collectGameAssets({elderhallCandidate:true});
const prior = new Set(collectGameAssets({elderhallCandidate:false}).map(e => e.url));

test("review build only admits named, lossless, digest-pinned originals and typed layouts", () => {
  const actual = new Map<string, Receipt>();
  const scenes = read("art");
  const poses = read("pose");
  for (const [prefix, ledger] of [["scene",scenes],["pose",poses]] as const) {
    assert.equal(sum(readFileSync("src/game/render/" + prefix + "-art.generated.ts")), ledger.catalog);
  }
  assert.deepEqual(Object.keys(scenes.scenes).sort(), Object.keys(drawings).sort());
  for (const [id,scene] of Object.entries(drawings)) {
    const record = scenes.scenes[id];
    for (const key of ["geometry","pack","review","layout"]) assert.match(record[key], /^[a-f0-9]{64}$/);
    assert.deepEqual(Object.keys(record.files).sort(), drawingKeys(id).map(k => k.slice(4)).sort());
    for (const file of Object.keys(record.files)) actual.set("/game/art/" + file + ".webp",record.files[file]);
    assert.deepEqual(record.files[id].size,scene.size);
    if (scene.sheet) assert.deepEqual(record.files[id + "-layers"].size,scene.sheet);
    if (scene.lightSheet) assert.deepEqual(record.files[id + "-lights"].size,scene.lightSheet);
  }
  assert.deepEqual(Object.keys(poses.files).sort(), Object.keys(studies).sort());
  for (const [id,atlas] of Object.entries(studies)) {
    const receipt = poses.files[id];
    assert.equal(receipt.status,"PREVIEW_ONLY");
    assert.match(receipt.package,/^[a-f0-9]{64}$/);
    assert.deepEqual(receipt.size,atlas.size);
    actual.set("/game/poses/" + id + ".webp",receipt);
  }
  for (const name of ["surround","landscapes"]) {
    for (const entry of read(name)) actual.set(entry.file,entry);
  }
  assert.deepEqual([...actual.keys()].sort(), ["art","poses","surround","landscapes"].flatMap(files).sort());
  for (const [url,receipt] of actual) {
    assert.equal(entries.filter(e => e.url === url).length,1,url);
    assert.equal(prior.has(url),false);
    const raw = readFileSync(join("public",url));
    assert.equal(sum(raw), receipt.sha256, url);
    assert.match(receipt.rgba, /^[a-f0-9]{64}$/);
    if (receipt.bytes) assert.equal(raw.length,receipt.bytes);
    // The handoff encoder emits just a VP8L chunk. Check both size fields
    // and reject trailing metadata, alternate formats and animation.
    assert.equal(raw.toString("ascii",0,4),"RIFF");
    assert.equal(raw.readUInt32LE(4)+8,raw.length);
    assert.equal(raw.toString("ascii",8,16),"WEBPVP8L",url);
    const chunk = raw.readUInt32LE(16);
    assert.equal(20+chunk+(chunk%2),raw.length);
    assert.equal(raw[20],0x2f);
    const bits = raw.readUInt32LE(21);
    assert.deepEqual([(bits & 0x3fff)+1,((bits >>> 14) & 0x3fff)+1],receipt.size);
  }
});

test("all maps have correctly sized paintings and each cut is contained in its atlas", () => {
  assert.deepEqual(Object.keys(MAPS).sort(), Object.keys(drawings).sort());
  for (const [id,plan] of Object.entries(drawings)) {
    const map = withMirefenLanterns(withBriarHabitats(withElderhallRevisited(MAPS[id]!,false),540),540);
    assert.deepEqual(plan.size,[map.ground[0]!.length*32,map.ground.length*32],id);
    const seen = new Set<string>();
    for (const layer of plan.layers) {
      const [x,y,w,h] = layer.source;
      const sheet = layer.kind === "lighting" && plan.lightSheet ? plan.lightSheet : plan.sheet;
      assert.ok(sheet && x >= 0 && y >= 0 && w > 0 && h > 0 && x+w <= sheet[0] && y+h <= sheet[1]);
      if (layer.kind !== "object") continue;
      assert.ok(layer.object && !seen.has(layer.object));
      seen.add(layer.object);
      // Check live anchors on the revision for which the art was made.
      if (isElderhallCandidateBuild()) {
        const obj = map.objects.find(o => o.id === layer.object);
        assert.ok(obj, id + "/" + layer.object);
        assert.deepEqual(layer.at,[obj.x+(obj.visual?.groundX ?? obj.w/2),obj.y+(obj.visual?.groundY ?? obj.h)]);
      }
    }
    assert.equal(plan.replaces.length,new Set(plan.replaces).size);
  }
});

test("only outdoor scenes and the observatory respond to the existing clock", () => {
  const day = nightWashAlpha(540), evening = nightWashAlpha(1080), midnight = nightWashAlpha(0);
  const existing = new Set(["briar_road", "elderhall", "meridian_well"]);
  for (const [map, art] of Object.entries(drawings)) {
    assert.equal(sceneNight(map, day, true), 0, map);
    assert.equal(sceneNight(map, midnight, false) > 0, existing.has(map), map);
    const lit = sceneNight(map, midnight, true);
    const outside = surroundFor(map) === "canopy";
    assert.equal(lit > 0, outside || map === "meridian_well", map);
    const lights = art.layers.filter(l => l.kind === "lighting" && sceneLight(map, l.effect, {}, lit) > 0);
    assert.equal(lights.length, outside ? 1 : 0, map);
    if (outside) {
      const effect = lights[0]!.effect;
      const dusk = sceneLight(map, effect, {}, sceneNight(map, evening, true));
      assert.equal(sceneLight(map, effect, {}, 0), 0, map);
      assert.ok(dusk > 0 && dusk < sceneLight(map, effect, {}, lit), map);
    }
    assert.equal(sceneLight(map, "unknown", {}, lit), 0);
  }
  assert.equal(sceneLight("home", "vesper", {}, midnight), 0);
  assert.equal(sceneLight("autumn_sanctuary", "awaken", {}, midnight), 0);
  assert.equal(sceneLight("autumn_sanctuary", "awaken", { sela_pledged: true }, day), 1);
});

test("village lamps require the correct surface and can never replace doors or overhangs", () => {
  const village = drawings.elderhall!;
  const day = drawingKeys("elderhall", false);
  assert.deepEqual(day, ["art_elderhall", "art_elderhall-layers"]);
  assert.deepEqual(drawingKeys("elderhall"), [...day, "art_elderhall-lights"]);
  assert.deepEqual(village.lightSheet, village.size);
  const mock = ([naturalWidth,naturalHeight]: readonly number[]) => ({naturalWidth,naturalHeight} as HTMLImageElement);
  const images: Record<string, HTMLImageElement> = { art_elderhall: mock(village.size) };
  assert.equal(readyDrawing("elderhall",images,...village.size),undefined);
  images["art_elderhall-layers"] = mock(village.sheet!);
  const plan = readyDrawing("elderhall",images,...village.size)!;
  assert.equal(sceneLightSheet(plan,images),undefined);
  images["art_elderhall-lights"] = mock([1,1]);
  assert.equal(sceneLightSheet(plan,images),undefined);
  const light = mock(village.size);
  images["art_elderhall-lights"] = light;
  assert.equal(readyDrawing("elderhall",images,...village.size),plan);
  assert.equal(sceneLightSheet(plan,images),light);
  assert.deepEqual(plan.lights.map(l => l.effect), ["hearthlight"]);
  assert.deepEqual(plan.lights[0]!.source, {x:0,y:0,width:768,height:576});
  delete images["art_elderhall-layers"];
  assert.equal(readyDrawing("elderhall",images,...village.size),undefined);
});

test("the pact is replaced exactly once after both images decode, with all twelve tree bases", () => {
  const plan = drawings.grove!;
  const [ground,atlas] = drawingKeys("grove");
  const image = ([naturalWidth,naturalHeight]: readonly number[]) => ({naturalWidth,naturalHeight} as HTMLImageElement);
  const images = { [ground!]: image(plan.size) };
  const ready = () => readyDrawing("grove",images,...plan.size);
  assert.equal(ready(),undefined);
  images[atlas!] = image([1,1]);
  assert.equal(ready(),undefined);
  images[atlas!] = image(plan.sheet!);
  const art = ready()!;
  assert.equal(sceneLightSheet(art,images),images[atlas!]);
  assert.deepEqual([...art.replaces],["grove-ritual"]);
  assert.deepEqual(art.under.map(l => l.visual), [{x:96,y:152,width:320,height:96,baseline:152}]);
  const trees = MAPS.grove!.objects.filter(o => o.sprite === "tree").map(o => o.id);
  assert.equal(trees.length,12);
  assert.deepEqual([...art.objects.keys()].filter(id => /^g\d+$/.test(id)).sort(), trees.sort());
  assert.equal(art.objects.get("g8")?.visual.baseline,160);
  assert.equal(groveLookAhead(448,32),64);
  assert.equal(groveLookAhead(144,32),0);
  assert.equal(groveLookAhead(336,32,512),96);
  for (const height of [332, 336]) {
    const top = 8.5 * 32 - height / 2 - groveLookAhead(height, 32, 512);
    assert.ok(top < 20 && top + height >= 320, "see the owl and the base of the post from the starting tile");
  }
  assert.throws(() => registerDrawing("grove",{...plan,layers:[...plan.layers,plan.layers.find(l => l.object === "g8")!]}));
  delete images[ground!];
  assert.equal(ready(),undefined);
});

test("the arch to Ashenbarrow stops before the open tile east of its mouth", () => {
  const warp = MAPS.wildwood!.warps.find(door => door.to === "ashenbarrow")!;
  const mouth = registerDrawing("wildwood", drawings.wildwood!).objects.get("cave_mouth")!.visual;
  const threshold = resolvePlayerScreenFootprint(warp.x * 32, warp.y * 32, 32, 0, 0);
  const beside = resolvePlayerScreenFootprint((warp.x + 1) * 32, warp.y * 32, 32, 0, 0);
  assert.equal(mouth.baseline, threshold.baseline);
  assert.ok(mouth.x <= threshold.x && mouth.x + mouth.width >= threshold.x + threshold.width);
  assert.ok(mouth.x + mouth.width <= beside.x, "keep the next pair of boots off the masonry");
});

test("west road in camp holds the tent peak and both feet on the first approach", () => {
  const tent = registerDrawing("briar_camp", drawings.briar_camp!).objects.get("camp_tent")!.visual;
  assert.equal(campLookAhead(352,512,32), 0);
  for (const [w,h] of [[512,332],[384,288]] as const) {
    const top = 8.5 * 32 - h / 2 - campLookAhead(w,h,32);
    assert.ok(top >= 0 && top < tent.y, "retain the top of the painted tent");
    assert.ok(top + h >= 10 * 32, "leave a full tile beyond the player's boots");
  }
  for (const width of [352,384,480,512]) {
    let previous = 0;
    for (let x = 0; x <= 17*32; ++x) {
      const left = clearingCameraX(x,width,18*32,32,9);
      assert.ok(left >= previous && left - previous <= 1);
      assert.ok(left <= x && x+32 <= left + width);
      if (x >= 4*32 && x <= 13*32) assert.ok(left <= 4*32 && left+width >= 14*32, "see Patch and the king together");
      previous = left;
    }
  }
});

test("the river fills the north margin without reversing travel or shifting the southern approach", () => {
  for (const height of [192, 288, 332, 336, 576]) {
    let before = 24;
    for (let y = 0; y <= height; y += .25) {
      const gap = springHeadroom(y, height, 32);
      assert.ok(gap >= 0 && gap <= before && before - gap <= .25);
      if (y + 16 >= height / 2) assert.equal(gap, 0);
      before = gap;
    }
  }
  assert.equal(springHeadroom(3 * 32, 288, 32), 24);
  assert.equal(springHeadroom(5 * 32, 288, 32), 0);
});

test("desktop keeps the grove path centered and the gate in view down to the cottage", () => {
  const left = clearingCameraX(8 * 32, 480, 512, 32, 8.5);
  assert.equal(8.5 * 32 - left, 240);
  const gate = registerDrawing("elderhall", drawings.elderhall!).objects.get("north_gate_candidate")!.visual;
  const exitY = MAPS.home!.warps.find(warp => warp.to === "elderhall")!.ty * 32;
  assert.equal(exitY, 15 * 32);
  for (const width of [704, 768]) {
    let last = 0;
    for (let y = 9 * 32; y <= exitY; y++) {
      const top = y + 16 - 240 - elderhallLookAhead(width, 480, 32, y);
      assert.ok(top <= gate.y - 32 && top + 480 >= y + 64);
      if (last) assert.ok(top >= last && top - last <= 1);
      last = top;
    }
  }
});

test("both wide cameras retain the gate ridge, the square and the approach to the well", () => {
  const town = registerDrawing("elderhall", drawings.elderhall!);
  const gate = town.objects.get("north_gate_candidate")!.visual;
  const well = town.objects.get("well")!.visual;
  assert.equal(elderhallLookAhead(352,576,32), 0);
  for (const [width,height] of [[512,332], [512,336], [384,288]] as const) {
    const top = 9.5 * 32 - height / 2 - elderhallLookAhead(width,height,32);
    assert.ok(top <= gate.y - 8);
    assert.ok(top + height >= well.baseline + 16);
  }
});

test("an enamel mark belongs only to the recorded first pact and leaves its stone walkable", () => {
  const stones = MAPS.grove!.objects.filter(o => o.id.startsWith("st_"));
  assert.equal(stones.length, 3);
  const [a, b] = stones.map(s => starterPactFlag(s.sprite));
  const ambiguous = { [a!]: true, [b!]: true, starter: true };
  for (const flags of [{ starter: true }, ambiguous]) {
    assert.equal(chosenStarter(flags), undefined);
    assert.deepEqual(visibleObjects(stones, flags), []);
  }
  const pending = { [a!]: true };
  assert.equal(chosenStarter(pending), undefined);
  assert.deepEqual(visibleObjects(stones, pending), stones);
  const seals = new Set<string>();
  for (const stone of stones) {
    const flags = Object.freeze({ starter: true, [starterPactFlag(stone.sprite)]: true });
    const chosen = chosenStarter(flags);
    assert.equal(chosen, stone.sprite);
    const mark = studies.grovekin!.clips["inlay_" + chosen]!;
    assert.equal(mark.length, 1);
    seals.add(mark[0]!.slice(0, 2).join(","));
    assert.deepEqual(visibleObjects(stones, flags), stones.filter(o => o !== stone));
    for (const o of stones) assert.equal(isObjectSolidAt(o, flags, o.x, o.y), o !== stone);
  }
  assert.equal(seals.size, 3);
});

test("both Briar animals react in place, reverse as Rowan leaves and rest with motion reduced", () => {
  for (const { id, speciesId } of BRIAR_SITES) {
    const [key] = familyKeys("field", [speciesId]);
    const sheet = key!.slice(5);
    const atlas = studies[sheet]!;
    const sequence = atlas.clips[id]!;
    assert.equal(sequence.length, 4);
    const source = {
      naturalWidth: atlas.size[0], naturalHeight: atlas.size[1],
      ownerDocument: { createElement: () => ({ getContext: () => ({ drawImage: () => {} }) }) },
    } as unknown as HTMLImageElement;
    const images = { [key!]: source };
    const gesture = (distance: number, reduced = false) =>
      fieldCreature(images, speciesId, false, 1150, reduced, { id, distance });
    const path = [4.4, 3.1, 2, 1.49, 0, 1, 2.1, 2.9, 3.95].map(d => gesture(d));
    const stamps = sequence.map((_, i) => poseFrame(images, sheet, id, i));
    assert.ok(stamps.every(Boolean));
    assert.equal(new Set(stamps).size, 4);
    [0, 1, 2, 3, 3, 3, 2, 1, 0].forEach((step, i) => assert.equal(path[i], stamps[step]));
    // Beyond the fourth tile the creature resumes its own idle clock.
    const away = { id, distance: 5 };
    for (const time of [0, 1150]) {
      assert.equal(fieldCreature(images, speciesId, false, time, false, away),
        fieldCreature(images, speciesId, false, time, false));
    }
    assert.notEqual(gesture(7), fieldCreature(images, speciesId, false, 0, false, away));
    const idle = poseFrame(images, sheet, speciesId);
    assert.ok(idle && !stamps.includes(idle));
    for (const d of [1, 2, 3, 4]) assert.equal(gesture(d, true), idle);
    assert.equal(fieldCreature(images, speciesId, false, 0, false), idle);
    assert.equal(fieldCreature({}, speciesId, false, 0, false, { id, distance: 1 }), undefined);
  }
});

test("every creature, supply and speaker has the appropriate display scale and registered poses", () => {
  for (const id of Object.keys(SPECIES)) {
    for (const [surface,n] of [["likeness",1],["folio",1],["field",2],["battle",4]] as const) {
      const [key] = familyKeys(surface,[id]);
      assert.ok(key, id+"/"+surface);
      const atlas = studies[key.slice(5)]!;
      const clip = atlas.clips[id]!;
      assert.equal(clip.length,n);
      if (surface === "battle") assert.ok(atlas.extents?.[id]);
      for (const [x,y,t] of clip) {
        assert.ok(t > 0 && x >= 0 && y >= 0 && x+atlas.cell[0] <= atlas.size[0] && y+atlas.cell[1] <= atlas.size[1]);
      }
    }
  }
  for (const id of ["emberkit","mirewhelp","briarling"]) assert.equal(studies.grovekin!.clips[id]?.length,3);
  for (const id of Object.keys(ITEMS)) for (const group of ["goods","shopgoods"]) assert.ok(studies[group]!.clips[id]);
  const pages = studies.headpieces!;
  assert.deepEqual(pages.cell, [240, 60]);
  const headings = ["lantern", "pack", "chronicle", "shop", "reliquary", "party"];
  assert.deepEqual(Object.keys(pages.clips).sort(), [...headings].sort());
  const starts = headings.map((key) => {
    assert.equal(pages.clips[key]!.length, 1);
    return pages.clips[key]![0]!.slice(0, 2).join(",");
  });
  assert.equal(new Set(starts).size, headings.length);
  for (const map of Object.values(MAPS)) for (const npc of map.npcs) {
    if (npc.sprite === "bramble") continue;
    const clip = studies.township!.clips[lookFor(npc.id)];
    assert.equal(clip?.length, 2, map.id + "/" + npc.id);
    assert.ok(clip![0]![2] > 3000 && clip![1]![2] < 150);
  }
  assert.equal(lookFor("cael_hall"),"cael");
  assert.equal(lookFor("keep_shop"),"keep_shop");
  for (const clip of Object.values(studies.rowan!.clips)) {
    assert.equal(clip.reduce((sum,f) => sum + f[2],0),160);
    assert.equal(poseAt(clip,159),3);
    assert.equal(poseAt(clip,160),0);
  }
});

test("trial scenery follows actual encounters and the foreground always covers the feet", () => {
  assert.deepEqual(landscapeKeys("thornkeep","keep"),landscapeKeys("warden_hall","keep"));
  assert.deepEqual(landscapeKeys("elderhall","grass"),["plate_elderhall"]);
  for (const map of Object.values(MAPS)) {
    if (map.encounters.length || map.encounterRegions?.length) assert.equal(landscapeKeys(map.id,map.battleBg).length,1,map.id);
  }
  for (const [w,h] of [[390,844],[1280,800],[844,390],[320,568]] as const) {
    for (const mark of [332,404]) {
      const foot = Math.round(h*.53);
      const stage = stageRect(w,h,foot,["view",458,mark]);
      assert.ok(stage.x <= 0 && stage.x + stage.w >= w && stage.top <= 0);
      assert.ok(stage.top + stage.h >= foot + Math.ceil(h*.147));
    }
  }
  const flags = Object.freeze({westroad_keeper_answered:true});
  assert.equal(sceneLight("hollowmere_underway","keeper",flags,0),1);
  assert.equal(sceneLight("hollowmere_underway","stayer",flags,1),0);
  assert.equal(sceneLight("elderhall","hearthlight",flags,0),0);
  assert.equal(sceneLight("elderhall","hearthlight",flags,.6),1);
  assert.equal(sceneLight("ashvale_manor","mirror",flags,.6),0);
});

test("the view includes all three companions from entry through the ring, with continuous camera travel", () => {
  for (const width of [352,384,480,512]) {
    let previous = 0;
    for (let player = 0; player <= 15*32; ++player) {
      const view = clearingCameraX(player,width,16*32,32,8.5);
      assert.ok(view >= previous && view - previous <= 1);
      assert.ok(view <= player && player + 32 <= view + width);
      if (player >= 4*32 && player <= 13*32) assert.ok(view <= 4*32-8 && view+width >= 12*32+8);
      previous = view;
    }
  }
});

test("each raised view continues its local panorama, without stretching a row of terrain", () => {
  const registered = new Set(collectGameAssets().map(asset => asset.key));
  const planes = new Set(Object.keys(drawings).map(panoramaFor));
  assert.deepEqual([...planes].sort(), ["canopy", "depths", "eaves", "fir", "river", "russet"]);
  assert.equal(panoramaFor("mirefen"), "river");
  assert.equal(panoramaFor("westroad"), "russet");
  if (isElderhallCandidateBuild()) for (const plane of planes) assert.ok(registered.has("surround_" + plane));
  const terrain = { width: 768 } as HTMLCanvasElement;
  const leaves = { naturalWidth: 720, naturalHeight: 164 } as HTMLImageElement;
  for (const gap of [0, 1, 13, 24, 67, 149]) for (const picture of [undefined, leaves]) {
    const bands: number[][] = [];
    let saved = 0, distant = 0, height = 0;
    const ctx = {
      canvas: { width: 320, height: 576 },
      save() { ++saved; }, restore() { --saved; },
      fillRect(x: number, y: number, w: number, h: number) {
        assert.deepEqual([x,y,w,h], [0,0,320,gap]);
      },
      translate(x: number, y: number) { assert.deepEqual([x,y], [0,gap]); height = y; },
      scale(x: number, y: number) { assert.deepEqual([x,y], [1,-1]); },
      drawImage(img: unknown, ...args: number[]) {
        assert.equal(saved, 1);
        if (img === leaves) {
          const [left, top, w, h] = args;
          assert.ok(left <= 0 && left + w >= 320 && top <= 0 && top + h === gap);
          ++distant;
        } else {
          assert.equal(img, terrain);
          assert.equal(height, gap);
          bands.push(args);
        }
      },
    };
    paintNorthEdge(ctx as unknown as CanvasRenderingContext2D, terrain, picture, 163, gap);
    assert.equal(distant, Number(!!picture && gap > 0));
    let offset = 0;
    for (const band of bands) {
      const h = Math.min(4, gap - offset);
      assert.deepEqual(band, [163,offset,320,h,0,offset,320,h]);
      offset += h;
    }
    assert.equal(offset, Math.min(24, gap));
    assert.equal(saved, 0);
  }
});

test("the border parts around the whole actor and stays still on an idle frame", () => {
  const vars = new Map<string, string>();
  let writes = 0;
  const style = {
    getPropertyValue(name: string) { return vars.get(name) ?? ""; },
    setProperty(name: string, value: string) { vars.set(name, value); ++writes; },
  };
  const canvas = { parentElement: { style }, width: 320, height: 576 } as unknown as HTMLCanvasElement;
  for (const edge of ["north", "south"] as const) {
    for (const [w, h] of [[320, 576], [352, 576], [352, 288], [416, 512]]) {
      canvas.width = w;
      canvas.height = h;
      for (const px of [0, 31, w / 2 - 16, w - 32]) for (let i = 0; i <= 32; i++) {
        const y = edge === "north" ? i : h - i - 32;
        const player = resolvePlayerScreenFootprint(px, y, 32, 0, 0);
        partBoughs(canvas, player, edge);
        const x = parseFloat(vars.get("--actor-center")!) * w / 100;
        const inset = Number(vars.get("--actor-inset")) * h;
        const center = edge === "north" ? inset : h - inset;
        const radius = Number(vars.get("--actor-radius")) * h;
        assert.equal(radius, 40);
        for (const a of [player.x, player.x + player.width]) for (const b of [player.y, player.baseline]) {
          assert.ok(Math.hypot(x - a, center - b) < .72 * radius);
        }
        const prior = writes;
        partBoughs(canvas, player, edge);
        assert.equal(writes, prior);
      }
    }
  }
});

test("the exterior stair follows all three scrolling interiors, including at sub-tile positions", () => {
  const vars = new Map<string, string>();
  let writes = 0;
  const style = {
    getPropertyValue(name: string) { return vars.get(name) ?? ""; },
    setProperty(name: string, value: string) { vars.set(name, value); ++writes; },
  };
  const canvas = { parentElement: { style }, width: 320 } as unknown as HTMLCanvasElement;
  for (const id of ["elderhall_cellar","warden_hall","ashvale_manor"]) {
    const map = MAPS[id]!;
    const exits = map.warps.filter(w => w.y === map.ground.length - 1).map(w => w.x + .5);
    if (id === "ashvale_manor") {
      const grate = map.objects.find(o => o.id === "manor_entry")!;
      exits.push(grate.x + grate.w / 2);
    }
    assert.ok(exits.length);
    const center = exits.reduce((a,b) => a+b) * 32 / exits.length;
    const width = map.ground[0]!.length * 32;
    for (const view of [320,384,416]) {
      canvas.width = view;
      for (let cam = 0; cam <= width - view; ++cam) {
        alignRoomExterior(canvas, id, cam, 32);
        const strip = parseFloat(vars.get("--facade-width")!) * view / 100;
        const left = parseFloat(vars.get("--facade-pan")!) * strip / 100;
        assert.ok(Math.abs(left + strip / 2 - (center - cam)) < .001);
        assert.ok(left <= .001 && left + strip >= view - .001);
        const prior = writes;
        alignRoomExterior(canvas, id, cam, 32);
        assert.equal(writes, prior);
      }
    }
  }
  const before = writes;
  alignRoomExterior(canvas,"grove",72,32);
  assert.equal(writes, before);
});

test("the coat stays visible behind a roof or a root with feet still concealed", () => {
  const actor = { y: 220, height: 40 };
  assert.equal(overhangRevealBottom(360, actor), 249);
  assert.equal(overhangRevealBottom(360, actor, true), 248);
  for (const [id, map, keys] of [
    ["elderhall", drawings.elderhall, ["h_shop", "h_home", "h_guild", "h_inn"]],
    ["thornkeep", drawings.thornkeep, ["k_inn", "k_hall", "k_shop"]],
  ] as const) {
    const art = registerDrawing(id, map);
    for (const [key, item] of art.objects) assert.equal(!!item.roof, keys.some(k => k === key), key);
    for (const key of keys) assert.ok(art.objects.get(key)?.roof, key);
  }
  assert.equal(overhangRevealBottom(230, actor), 230);
  assert.equal(overhangRevealBottom(200, actor), 200);
  assert.equal(overhangRevealBottom(40, { y: -10, height: 40 }), 19);
});

test("occlusion keeps the atlas cut intact and composites a separate actor-sized mask only on overlap", () => {
  const plan = registerDrawing("elderhall", drawings.elderhall!);
  const roof = plan.objects.get("h_home")!;
  const sheet = {} as HTMLImageElement;
  const cel = {} as HTMLCanvasElement;
  const output: unknown[][] = [];
  const stamps: unknown[][] = [];
  const mask = {
    clearRect() {}, save() {}, restore() {}, fillRect() {},
    drawImage(...args: unknown[]) { stamps.push(args); },
  };
  const buffer = { width: 0, height: 0, getContext: () => mask };
  const ctx = {
    canvas: { ownerDocument: { createElement: () => buffer } },
    drawImage(...args: unknown[]) { output.push(args); },
  } as unknown as CanvasRenderingContext2D;
  const actor = resolvePlayerScreenFootprint(128, 352, 32, 0, 0);
  paintPlaced(ctx, sheet, roof, 10, 16, { ...actor, x: -90 }, "painting", cel);
  assert.equal(output.length, 1);
  assert.equal(stamps.length, 0);
  paintPlaced(ctx, sheet, roof, 10, 16, actor, "painting", cel);
  assert.equal(output.length, 3);
  assert.deepEqual(output[0], output[1], "the roof remains an ordinary full draw");
  assert.equal(output[2]![0], buffer);
  assert.equal(buffer.width, 30);
  assert.equal(buffer.height, 42);
  assert.equal(output[2]![6] as number + (output[2]![8] as number), overhangRevealBottom(1000, actor, true) - 16);
  assert.equal(stamps[0]![0], cel);
  const { x, y, width, height } = roof.source;
  assert.deepEqual(stamps.at(-1)!.slice(0, 5), [sheet, x, y, width, height]);
});
