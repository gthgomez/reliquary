import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { collectGameAssets, isElderhallCandidateBuild } from "../assets.ts";
import { ITEMS, SPECIES } from "../content.ts";
import { MAPS } from "../maps.ts";
import { withElderhallRevisited } from "../world/elderhall-revisited.ts";
import { withBriarHabitats } from "../world/briar-habitats.ts";
import { withMirefenLanterns } from "../world/mirefen-lanterns.ts";
import { drawings } from "./scene-art.generated.ts";
import { studies } from "./pose-art.generated.ts";
import { familyKeys, lookFor, poseAt } from "./pose-art.ts";
import { landscapeKeys, stageRect } from "./landscape.ts";
import { drawingKeys, groveCameraX, groveLookAhead, overhangRevealBottom, readyDrawing, registerDrawing, sceneLight } from "./scene-art.ts";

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
      assert.ok(plan.sheet && x >= 0 && y >= 0 && w > 0 && h > 0 && x+w <= plan.sheet[0] && y+h <= plan.sheet[1]);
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
  assert.deepEqual([...art.replaces],["grove-ritual"]);
  assert.deepEqual(art.under.map(l => l.visual), [{x:96,y:152,width:320,height:96,baseline:152}]);
  const trees = MAPS.grove!.objects.filter(o => o.sprite === "tree").map(o => o.id);
  assert.equal(trees.length,12);
  assert.deepEqual([...art.objects.keys()].filter(id => /^g\d+$/.test(id)).sort(), trees.sort());
  assert.equal(art.objects.get("g8")?.visual.baseline,160);
  assert.equal(groveLookAhead(448,32),64);
  assert.equal(groveLookAhead(144,32),0);
  assert.throws(() => registerDrawing("grove",{...plan,layers:[...plan.layers,plan.layers.find(l => l.object === "g8")!]}));
  delete images[ground!];
  assert.equal(ready(),undefined);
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
  for (const width of [352,384,512]) {
    let previous = 0;
    for (let player = 0; player <= 15*32; ++player) {
      const view = groveCameraX(player,width,16*32,32);
      assert.ok(view >= previous && view - previous <= 1);
      assert.ok(view <= player && player + 32 <= view + width);
      if (player >= 4*32 && player <= 13*32) assert.ok(view <= 4*32-8 && view+width >= 12*32+8);
      previous = view;
    }
  }
});

test("behind a solid eave or a high root only the upper body is outlined", () => {
  const actor = { y: 220, height: 40 };
  assert.equal(overhangRevealBottom(360, actor), 247);
  assert.equal(overhangRevealBottom(360, actor, true), 244);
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
  assert.equal(overhangRevealBottom(40, { y: -10, height: 40 }), 17);
});
