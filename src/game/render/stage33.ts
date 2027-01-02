import { reviewActor, roadProfile } from "./road-review35.ts";
import { loadRoad33, roadMesh33 } from "./road-pack33.ts";
import { camera, marks, roadCamera, type Camera33, type XYZ } from "./camera33.ts";
import { createCast33, type CastActor33, type CastPlacement33 } from "./cast33.ts";
import { makeCascade } from "./cascade33.ts";
import { makeValley, type GroundFx } from "./valley33.ts";
import { rowanPerformance } from "./rowan-pact.ts";
import { step } from "./road-script.ts";
import type { Scene } from "./cinematic-stage.ts";
import type { FramePlan } from "./battle-director.ts";
import type { BattleActorAnchors, BattleAnimSide } from "./battle-creature-anim.ts";
import { battleRig, warmBattleRigs } from "./duel-rig.ts";
import type { BattleState } from "../types.ts";

function makeStage(
  road: HTMLImageElement,
  cross: HTMLImageElement,
  bytes: Uint8Array<ArrayBuffer>,
) {
  const surface = document.createElement("canvas");
  surface.dataset.briarStage = "3.5";
  const gl = surface.getContext("webgl2", {
    antialias: false,
    alpha: false,
    depth: true,
    stencil: true,
    preserveDrawingBuffer: false,
  });
  if (!gl) return;
  surface.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
  });
  surface.addEventListener("webglcontextrestored", () => {
    renderer = undefined;
  });
  const profile = roadProfile(gl);
  const valley = makeValley(gl, road, cross, bytes);
  const cascade = makeCascade(gl);
  const actors = createCast33(gl);
  if (!actors) throw Error("Briar actor programs unavailable");
  // Shed fragment work on slow devices. The HUD stays at native resolution.
  let tier = 1,
    late = 0,
    fast = 0,
    last = 0;
  function begin(
    view: Camera33,
    w: number,
    h: number,
    time: number,
    ground: GroundFx,
    wind: number,
    hold = false,
  ) {
    const now = performance.now(),
      dt = now - last;
    last = now;
    late = dt > 34 && dt < 140 ? late + 1 : Math.max(0, late - 1);
    fast = dt < 21 ? fast + 1 : 0;
    if (late >= 18) {
      tier = Math.max(0.8, tier - 0.1);
      late = 0;
    }
    if (fast >= 180) {
      tier = Math.min(1, tier + 0.1);
      fast = 0;
    }
    const s = Math.min(1, 1280 / w, 960 / h) * tier;
    const x = Math.max(1, Math.round(w * s)),
      y = Math.max(1, Math.round(h * s));
    if (surface.width !== x || surface.height !== y) {
      surface.width = x;
      surface.height = y;
      gl!.viewport(0, 0, x, y);
    }
    profile?.start("terrain");
    const stats = valley.paint(view, time, ground, wind, hold);
    surface.dataset.scenery = stats.status;
    surface.dataset.roadCorners = String(stats.submitted);
    profile?.start("cascade");
    cascade.water(view, time, ground.light, ground.heat);
    profile?.finish();
  }
  return { gl, actors, surface, begin, cascade, profile };
}
let renderer: ReturnType<typeof makeStage> | null;
type Images = Scene["images"];
export function warmBriar33(images: Images) {
  if (typeof document === "undefined") return;
  const road = images["cinema_briar-road"],
    cross = images.cinema_crossing;
  if (!road?.naturalWidth || !cross?.naturalWidth) return;
  if (renderer === undefined) {
    const bytes = roadMesh33();
    if (!bytes) {
      void loadRoad33();
      return;
    }
    try {
      renderer = makeStage(road, cross, bytes) ?? null;
    } catch (e) {
      console.warn("Falling back to the illustrated road", e);
      renderer = null;
    }
  }
  return renderer && !renderer.gl.isContextLost() ? renderer : undefined;
}
type Scar = { born: number; center: XYZ };
const burns = new WeakMap<BattleState, Scar>();
const unit = (t: number) => Math.max(0, Math.min(1, t));
const mix = (a: XYZ, b: XYZ, t: number): XYZ => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const shadow = (p: XYZ, r: number): XYZ => [
  p[0],
  p[1],
  Math.max(0.001, r * (1 - unit(p[2]) * 0.49)),
];
export function ground33(
  battle: BattleState,
  p: FramePlan,
  clock: number,
  player: XYZ,
  foe: XYZ,
  rowan: XYZ,
  allyAlpha: number,
  foeAlpha: number,
  reduce: boolean,
): GroundFx {
  const fire = p.id === "cinder" && p.actor === "player";
  if (fire && p.hurt && !reduce && !p.miss) {
    // The ground receives the strike at the target's planted position. Keep
    // the world coordinate when it recoils, surrenders or leaves the frame.
    burns.set(battle, { born: clock - Math.max(0, p.time - p.hit) / 1000, center: marks.foe });
  }
  const scar = burns.get(battle),
    age = scar ? Math.max(0, clock - scar.born) : Infinity;
  const heat = reduce ? 0 : Math.max(0, 1 - age / 4);
  const f = p.binding
    ? unit((p.time - p.release) / Math.max(1, p.hit * 0.58 - p.release))
    : unit((p.time - p.release) / Math.max(1, p.hit - p.release));
  const src = p.binding ? rowan : player,
    at = mix(src, foe, f);
  const strength = reduce
    ? 0
    : fire || p.binding
      ? (1 - p.recovery) * unit(p.time / 220)
      : heat * 0.31;
  const color: XYZ = !p.binding
    ? [1, 0.38, 0.05]
    : p.sigil === "thorn_sigil"
      ? [0.24, 1, 0.47]
      : p.sigil === "relic_sigil"
        ? [0.25, 0.71, 1]
        : [1, 0.69, 0.2];
  return {
    shadows: [shadow(player, allyAlpha * 0.94), shadow(foe, 0.89 * foeAlpha), shadow(rowan, 0.58)],
    burn:
      scar && age < 12 && !reduce
        ? [scar.center[0], scar.center[1], 1 - step(age, 7, 12)]
        : undefined,
    heat,
    light: {
      color,
      strength,
      position: fire || p.binding ? [at[0], at[1], 0.67] : [marks.foe[0], marks.foe[1], 0.15],
    },
  };
}
function anchor(
  view: Camera33,
  actor: CastActor33,
  side: BattleAnimSide,
  contact: boolean,
): BattleActorAnchors {
  const { min, max } = actor.bounds;
  const chest = view.project(contact ? actor.guard : actor.chest),
    mouth = view.project(actor.mouth);
  // Opposite corners of an axis-aligned box can greatly overstate width
  // in a profile shot. Measure the cross-section at the actor's mid-depth.
  const x = (min[0] + max[0]) * 0.5,
    y = (min[1] + max[1]) * 0.5,
    z = (min[2] + max[2]) * 0.5;
  const center = view.project([x, y, z]),
    top = view.project([x, y, max[2]]),
    base = view.project([x, y, min[2]]);
  const half =
    Math.hypot((max[0] - min[0]) * view.right[0], (max[1] - min[1]) * view.right[1]) * 0.5;
  const edge = view.project([x + half * view.right[0], y + half * view.right[1], z]);
  const w = Math.max(1, 2 * (edge.x - center.x));
  return { side, x: center.x - w / 2, y: top.y, w, h: Math.max(1, base.y - top.y), chest, mouth };
}
function perform(scene: Scene, p: FramePlan, stage: NonNullable<typeof renderer>) {
  const { gate: g, battle: b, images } = scene;
  const joined = b.phase === "win" && b.reward?.outcome === "bound";
  const clock = g.reduce ? 0 : scene.clock;
  const view = camera(roadCamera(g, p, joined, clock), g.w, g.h);
  const { surface, gl, actors, cascade } = stage;
  const { prepareCreature, creature } = actors;
  const intro = p.id === "entry" && p.end === 5200 && !g.reduce && !g.fast;
  const t = p.time;
  const call = intro && t >= 1100 && t < 2150;
  const landing = intro && t >= 2150 && t < 3150;
  const challenge = intro && t >= 3150 && t < 4500;
  const arrive = landing ? step(t, 2150, 2550) : 1;
  const pm = p.moveActor("player", 0, 0),
    fm = p.moveActor("foe", 0, 0);
  const options = { plan: p, gate: g, ms: clock * 1000 };
  const fox = prepareCreature({
    ...options,
    id: "emberkit",
    side: "player",
    victoryMs: scene.victoryMs,
    rare: scene.player.palette === "moonlit",
  });
  const rat = prepareCreature({
    ...options,
    id: "gutterrat",
    side: "foe",
    rare: scene.foe.palette === "moonlit",
  });
  if (!fox || !rat) return;
  const playerAlpha =
    joined || (intro && t < 2150)
      ? 0
      : intro
        ? step(t, 2150, 2320)
        : scene.playerAlpha * pm.opacity;
  const foeAlpha = intro && t < 3150 ? 0 : joined || intro ? 1 : scene.foeAlpha * fm.opacity;
  const player: CastPlacement33 = {
    foot: marks.player,
    viewProjection: view.matrix,
    height: 1.39,
    yaw: 0.34,
    alpha: playerAlpha,
    draw: playerAlpha > 0.001,
  };
  const foe: CastPlacement33 = {
    foot: marks.foe,
    viewProjection: view.matrix,
    height: 1.43,
    yaw: Math.PI + 0.51,
    alpha: foeAlpha,
    draw: foeAlpha > 0.001,
  };
  if (p.binding && !g.reduce && !g.portrait) player.draw = false;
  if (landing)
    player.foot = [
      -1.08 - 1.46 * (1 - arrive),
      -2.25 - 0.62 * (1 - arrive),
      0.65 * Math.sin(Math.PI * arrive),
    ];
  if (challenge || (p.entering && p.end === 1200)) {
    const approach = challenge ? step(t, 3150, 3510) : step(t, 0, 390);
    foe.foot = [1.8 + 1.68 * (1 - approach), 1.4 + 0.4 * (1 - approach), 0];
  }
  if (p.binding && !g.reduce) foe.foot = [1.8 + (fm.dx / g.w) * 4, 1.4, 0];
  if (joined) {
    const u = g.reduce ? 1 : step(scene.boundMs ?? 950, 0, 720);
    foe.foot = [-1.13 - 0.63 * u, 2.62, 0];
    foe.yaw = Math.PI + 0.32;
  }
  if (p.striking && p.travel > 0 && !g.reduce) {
    const ally = p.actor === "player";
    const attacking = ally ? player : foe;
    attacking.yaw = Math.atan2(3.65, 2.88) + (ally ? 0 : Math.PI);
    const a = creature(ally ? fox : rat, { ...attacking, draw: false });
    const d = creature(ally ? rat : fox, { ...(ally ? foe : player), draw: false });
    if (!a || !d) return;
    const f = attacking.foot;
    const u = p.travel * (p.miss ? 0.72 : 1);
    attacking.foot = [
      f[0] + u * (d.guard[0] - a.mouth[0]),
      f[1] + u * (d.guard[1] - a.mouth[1]),
      Math.max(0, d.guard[2] - a.mouth[2]) * u + u * (1 - u) * 0.62,
    ];
  }
  const trainer: XYZ = marks.rowan;
  const ground = ground33(
    b,
    p,
    clock,
    player.foot,
    foe.foot,
    trainer,
    playerAlpha,
    foeAlpha,
    g.reduce,
  );
  stage.begin(view, g.w, g.h, clock, ground, g.reduce ? 0 : 1, !intro && !p.active && !joined);
  const { motionClip, sample } = rowanPerformance(scene, p);
  stage.profile?.start("actors");
  const row = actors.rowan({
    images: {
      c: images.cinema_rowan_commands,
      p: images.cinema_rowan_pact,
      r: images.cinema_rowan_turns,
    },
    viewProjection: view.matrix,
    foot: trainer,
    yaw: view.angle * 0.72,
    height: 1.89,
    clip: call ? "signal" : motionClip,
    frame: call ? 1 + 30 * unit((t - 1100) / 1050) : g.reduce ? 1 : sample,
    glow: call ? step(t, 1400, 1940) : p.binding ? ground.light.strength : 0,
  });
  const pa = creature(fox, player),
    fa = creature(rat, foe);
  stage.profile?.finish();
  if (!pa || !fa || !row || gl.isContextLost()) return;
  const landingDust = landing ? unit((t - 2540) / 490) : 0;
  const kickDust = p.striking && !p.miss ? unit((p.time - p.hit) / 380) : 0;
  const dustAt = landing || p.actor === "foe" ? marks.player : marks.foe;
  if (!g.reduce)
    cascade.particles(
      view,
      clock,
      ground.heat,
      ground.burn,
      g.reduce ? undefined : [dustAt[0], dustAt[1], landingDust || kickDust],
    );
  const a = anchor(view, pa, "player", p.striking),
    d = anchor(view, fa, "foe", p.striking);
  const sole = view.project(trainer);
  const height = sole.y - view.project([trainer[0], trainer[1], 1.89]).y;
  const palm = view.project(row.palm);
  // These tags are diagnostic only. The browser test also checks the depth
  // draws and the final drawImage into the game's visible canvas.
  surface.dataset.briarShot = call
    ? "signal"
    : landing
      ? "landing"
      : challenge
        ? "challenge"
        : intro && t < 1100
          ? "orbit"
          : p.binding
            ? "pact"
            : joined
              ? "greet"
              : "command";
  if (stage.profile) {
    surface.dataset.review = JSON.stringify({
      viewport: [g.w, g.h],
      palm: [palm.x, palm.y],
      player: reviewActor(view, fox, player),
      foe: reviewActor(view, rat, foe),
      grip: row.palm,
      matrix: Array.from(view.matrix),
    });
  }
  surface.dataset.briarActors = (player.draw ? "p" : "") + (foe.draw ? "f" : "");
  return {
    surface,
    a,
    d,
    height,
    palm,
    call,
    landing,
    challenge,
    arrive,
    view,
    tail: view.project(pa.tail),
    playerAlpha,
    foeAlpha,
  };
}

export function battle33(s: Scene, p: FramePlan) {
  if (
    s.map !== "briar_road" ||
    s.gate.trial ||
    s.player.speciesId !== "emberkit" ||
    s.foe.speciesId !== "gutterrat"
  )
    return;
  if (!battleRig("emberkit") || !battleRig("gutterrat")) {
    warmBattleRigs(["emberkit", "gutterrat"]);
    return;
  }
  const stage = warmBriar33(s.images);
  if (!stage) return;
  try {
    return perform(s, p, stage);
  } catch (e) {
    renderer = null;
    console.warn("Road unavailable, using painted battle", e);
    return;
  }
}
