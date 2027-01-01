import type { BattleAnimSide as Side } from "./battle-creature-anim.ts";
import type { FramePlan, BattleGate, Movement } from "./battle-director.ts";
import { battleRig, type Rig, type Clip } from "./duel-rig.ts";
import { createSurface, frameRig, rasterize } from "./duel-raster.ts";
import { createDuelGL } from "./duel-gl.ts";

const unit = (n: number) => Math.max(0, Math.min(1, n));

// The jaw closes at 60% of the authored strike. Breath leaves at 29% of
// cast. Retiming around the controller's markers keeps Fast and Skip honest.
export function performancePose(plan: FramePlan, side: Side, ms: number, reduce: boolean,
  victoryMs?: number): { clip: Clip; phase: number } {
  const { actor, progress, striking, casting, recovery, hit, release, time, hurt, id } = plan;
  if (reduce) return { clip: "idle", phase: 0 };
  if (side === "player" && victoryMs != null && victoryMs < 1080)
    return { clip: "victory", phase: unit(victoryMs / 1080) };
  if (id === "knockout" && actor === side) return { clip: "defeat", phase: unit(progress * 1.19) };
  if (plan.binding && side === "foe") return { clip: "bind", phase: progress };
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
  return { surface: createSurface(rig), canvas, context, gl: createDuelGL(rig), key: "", image: undefined as ImageData | undefined,
    projection: undefined as ReturnType<typeof rasterize> | undefined };
}

// At most two reusable pixel surfaces, including in mirror matches.
const layers: Partial<Record<Side, ReturnType<typeof newLayer>>> = {};

export function duelActor(id: string, side: Side, gate: BattleGate, plan: FramePlan,
  height: number, ms: number, victoryMs?: number) {
  const rig = battleRig(id);
  if (!rig || (plan.hero && plan.hero !== side)) return;
  const ally = side === "player";
  const { clip, phase } = performancePose(plan, side, ms, gate.reduce, victoryMs);
  const mark = plan[side];
  const close = !!plan.hero;
  const yaw = close ? -.31 - .32*plan.progress : plan.active ? (ally ? -.16 : -.28) : (ally ? .715 : -.65);
  const pitch = close ? .058 : plan.active ? .096 : .168;
  // Leave room for the raised forepaws and swept ears in reaction close-ups.
  const accent = !plan.active && !ally && !gate.portrait && gate.dockLeft > .5 ? 1.14 : 1;
  const size = Math.min(mark.y - plan.safeTop, height * accent) * (close && clip === "recoil" ? .895 : .968);
  let layer = layers[side];
  if (layer?.surface.rig !== rig) layers[side] = layer = newLayer(rig);
  const { surface, canvas, context } = layer;
  if (!context) return;
  const key = [clip, phase, yaw, pitch, mark.maxW, size].join("/");
  if (key !== layer.key || !layer.projection) {
    const view = frameRig(rig, yaw, pitch, mark.maxW * .955, size);
    layer.projection = rasterize(surface, view, clip, phase, layer.gl?.draw);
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
  const guard = { x: chest.x * .34 + mouth.x * .66, y: chest.y * .76 + mouth.y * .24 };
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
  const amount = plan.time < plan.hit
    ? unit((plan.time - plan.release * .78) / Math.max(1, plan.hit - plan.release * .78))
    : 1 - unit((plan.recovery - .12) / .88);
  const ease = amount * amount * (3 - 2*amount);
  const distance = plan.foe.x - plan.player.x - attacker.mouth.x - defender.guard.x;
  const extra = plan.miss ? gate.w * .135 : 0;
  motion.dx = dir * ease * Math.max(0, distance - extra);
  motion.lift = ease * Math.max(0, attacker.mouth.y - defender.guard.y) + motion.lift * .42;
}
