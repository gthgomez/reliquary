import { castLight, track, transition } from "./duel-blend.ts";
import type { BattleAnimSide as Side } from "./battle-creature-anim.ts";
import type { FramePlan, BattleGate, Movement } from "./battle-director.ts";
import { battleRig, type Rig, type Clip } from "./duel-rig.ts";
import { createSurface, frameRig, rasterize } from "./duel-raster.ts";
import { createDuelGL } from "./duel-gl.ts";

const unit = (n: number) => Math.max(0, Math.min(1, n));

// The jaw closes at 60% of the authored strike. Breath leaves at 29% of
// cast. Retiming around the controller's markers keeps Fast and Skip honest.
export function performancePose(plan: FramePlan, side: Side, ms: number, reduce: boolean,
  victoryMs?: number, fast = false): { clip: Clip; phase: number } {
  const { actor, progress, striking, casting, recovery, hit, release, time, hurt, id } = plan;
  if (reduce) return { clip: "idle", phase: 0 };
  if (side === "player" && victoryMs != null && victoryMs < 1080)
    return { clip: "victory", phase: unit(victoryMs / 1080) };
  if (id === "entry" && !fast && plan.end === 1200) {
    if (side === "player" && time < 600) return { clip: "landing", phase: unit(time / 600) };
    if (side === "foe") return time < 390
      ? { clip: "brake", phase: unit(time / 390) }
      : { clip: "challenge", phase: unit((time - 390) / 810) };
  }
  if (id === "entry" && !fast && plan.end > 4000) {
    if (side === "player" && time >= 2150 && time < 3150)
      return { clip: "landing", phase: unit((time - 2150) / 1000) };
    if (side === "foe" && time >= 3150 && time < 4500) {
      // Match the bound to the stage's approach, then growl at the settled mark.
      const approach = time - 3150;
      return approach < 360
        ? { clip: "brake", phase: approach / 360 }
        : { clip: "challenge", phase: (approach - 360) / 990 };
    }
  }
  if (plan.entering && side === "foe" && plan.end <= 4000) return { clip: "run", phase: progress };
  if (id === "knockout" && actor === side) return { clip: "defeat", phase: unit(progress * 1.19) };
  if (plan.binding && side === "foe") {
    const result = plan.bindResult;
    if (time >= hit && result)
      return { clip: result === "accepted" ? "accept" : "reject", phase: recovery };
    return { clip: "bind", phase: result ? unit(time / Math.max(1, hit)) : progress };
  }
  if (actor === side) {
    if (striking) return { clip: "strike", phase: time < hit ? .6*time/hit : .6 + .4*recovery };
    if (casting) return { clip: "cast", phase: time < release ? .29*time/release
      : .29 + .71 * unit((time - release) / Math.max(1, plan.end - release)) };
    if (id === "switch-in" || id === "switch-out")
      return { clip: "run", phase: id === "switch-in" ? recovery : progress };
  } else if (hurt) return { clip: "recoil", phase: recovery };
  const cycle = side === "player" ? 1760 : 1390;
  return { clip: "idle", phase: Math.floor(((ms + (side === "player" ? 230 : 0)) % cycle) * .03) / (.03 * cycle) };
}

function newLayer(rig: Rig) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  return { track:track(rig.frameSize), framing:undefined as ReturnType<typeof frameRig>|undefined, viewKey:"", surface: createSurface(rig), canvas, context, gl: createDuelGL(rig), key: "", image: undefined as ImageData | undefined,
    projection: undefined as ReturnType<typeof rasterize> | undefined };
}

// At most two reusable pixel surfaces, including in mirror matches.
const layers: Partial<Record<Side, ReturnType<typeof newLayer>>> = {};

export function duelActor(id: string, side: Side, gate: BattleGate, plan: FramePlan,
  height: number, ms: number, victoryMs?: number) {
  const rig = battleRig(id);
  if (!rig || (plan.hero && plan.hero !== side)) return;
  const ally = side === "player";
  const { clip, phase } = performancePose(plan, side, ms, gate.reduce, victoryMs, gate.fast);
  const mark = plan[side];
  const close = !!plan.hero;
  const yaw = close ? -.36 - .28*plan.progress : plan.active
    ? (ally ? -.16 + plan.track : -.28 - plan.track)
    : (ally ? .40 : -.60);
  const pitch = close ? .058 : plan.active ? .096 : .168;
  // Leave room for the raised forepaws and swept ears in reaction close-ups.
  const accent = !plan.active && !ally && !gate.portrait && gate.dockLeft > .5 ? 1.14 : 1;
  const size = Math.min(mark.y - plan.safeTop, height * accent) * (close && clip === "recoil" ? .895 : .968);
  let layer = layers[side];
  if (layer?.surface.rig !== rig) layers[side] = layer = newLayer(rig);
  const { surface, canvas, context } = layer;
  if (!context) return;
  const contact = clip==="strike" ? plan.hit-plan.time : clip==="cast" ? plan.release-plan.time : Infinity;
  const mix=transition(layer.track,surface.pose,clip,ms,gate.fast||gate.reduce,contact);
  const glow=gate.reduce?0:castLight(plan,ally);
  const tint=plan.binding ? (plan.sigil==="thorn_sigil"?[16,100,49]:plan.sigil==="relic_sigil"?[30,72,118]:[108,76,18]) : undefined;
  const viewKey=[yaw,pitch,mark.maxW,size].join("/");
  const key=[clip,phase,viewKey,mix?.weight,glow,plan.sigil].join("/");
  if (key !== layer.key || !layer.projection) {
    if (!layer.framing || layer.viewKey!==viewKey) {
      layer.framing=frameRig(rig,yaw,pitch,mark.maxW*.955,size);
      layer.viewKey=viewKey;
    }
    const view=layer.framing;
    layer.projection = rasterize(surface, view, clip, phase, layer.gl?.draw,mix,glow,tint);
    if (!layer.projection.gpu) {
      layer.gl = undefined;
      if (layer.image?.data !== surface.pixels) {
        canvas.width = surface.width;
        canvas.height = surface.height;
        layer.image = new ImageData(surface.pixels, surface.width, surface.height);
      }
      context.putImageData(layer.image, 0, 0, 0, 0, layer.projection.sw, layer.projection.sh);
    }
    layer.key = key;
  }
  const { chest, mouth } = layer.projection;
  // Emberkit strikes high. Register against the upper shoulder instead
  // of lifting the rat or burying the attacker in the dirt to align jaws.
  const high = plan.pair && plan.actor === "player" && plan.striking && !ally;
  const guard = { x: chest.x * .34 + mouth.x * .66,
    y: chest.y * .76 + mouth.y * .24 - (high ? .23 * layer.projection.h : 0) };
  return { ...layer.projection, guard, canvas: layer.gl?.canvas ?? canvas, clip, phase };
}
export type DuelActor = NonNullable<ReturnType<typeof duelActor>>;

/** Use the attacker and defender's projected sockets, keeping foot travel
 * separate from the motion already in the armature. */
export function registerDuel(plan: FramePlan, gate: BattleGate, motion: Movement,
  attacker?: DuelActor, defender?: DuelActor) {
  if (gate.reduce || !attacker) return;
  if (attacker.clip === "defeat") {
    motion.lift = 0;
    motion.opacity = 1 - unit((plan.progress - .78) / .22) ** 2;
  }
  if (attacker.clip !== "strike" || !defender) return;
  const dir = plan.actor === "player" ? 1 : -1;
  const distance = plan.foe.x - plan.player.x - attacker.mouth.x - defender.guard.x;
  const extra = plan.miss ? gate.w * .135 : 0;
  // The backwards tail sweep extends beyond half of the posed width.
  // Use the raster's signed left bound to keep the windup inside the gate.
  const edge = dir === 1 ? plan.player.x : gate.w - plan.foe.x;
  const inset = Math.max(0, 2 - edge - attacker.x);
  motion.dx = dir * Math.max(inset, plan.travel * Math.max(0, distance - extra));
  // Apply the approach arc *only* between launch and contact. The strike
  // pose already contains a jump. A smaller, quicker bound on the way back
  // avoids skating backwards over the dirt once the jaw opens again.
  const reach = Math.max(0, attacker.mouth.y - defender.guard.y);
  const bound = plan.time < plan.hit ? .085 : .119;
  const arc = plan.travel * (1 - plan.travel) * 4;
  const clearance = Math.max(0, plan[plan.actor].y + attacker.y - plan.safeTop);
  motion.lift = Math.min(clearance, plan.travel * reach + arc * bound * attacker.h);
}
