import type { BattleState } from "../types.ts";
import type { BattleGate, FramePlan, Movement } from "./battle-director.ts";
import type { BattlePresentationState } from "./battle-presentation.ts";
import { paintShadow, type battleArt } from "./battle-art.ts";
import { paintRowanMotion, type RowanClip } from "./rowan-motion.ts";

type Scene = {
  gate: BattleGate;
  images: Readonly<Record<string, HTMLImageElement>>;
  battle: BattleState;
  state?: BattlePresentationState;
  clock: number;
  boundMs?: number;
};
type Canvas = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const unit = (x: number) => Math.min(1, Math.max(0, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// Coordinates in each 512px cel. Register the sole separately from the
// pendant so a lunge carries the light forward without a sliding back foot.
const sockets = [
  [249, 485, 222, 271],
  [245, 485, 337, 195],
  [245, 485, 267, 264],
  [237, 482, 140, 272],
  [237, 482, 429, 183],
  [252, 484, 276, 231],
];
const command = [
  [247, 488],
  [239, 485],
  [222, 485],
  [241, 475],
  [205, 468],
  [205, 472],
];

function light(c: Canvas, x: number, y: number, r: number, tint: string) {
  const grad = c.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, "#ffffe8");
  grad.addColorStop(0.18, tint + "ab");
  grad.addColorStop(1, tint + "00");
  c.fillStyle = grad;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}

function filament(c: Canvas, tint: string, width: number) {
  c.lineWidth = width * 4;
  c.strokeStyle = tint + "48";
  c.stroke();
  c.lineWidth = width * 1.9;
  c.strokeStyle = tint;
  c.stroke();
  c.lineWidth = width * 0.75;
  c.strokeStyle = "#fffbe6";
  c.stroke();
}

function rune(c: Canvas, x: number, y: number, radius: number, tint: string, kind: number) {
  c.save();
  c.translate(x, y);
  c.scale(radius, radius);
  c.fillStyle = "#2b1c2fc9";
  c.beginPath();
  c.arc(0, 0, 1, 0, TAU);
  c.fill();
  c.beginPath();
  c.arc(0, 0, 1, 0, TAU);
  if (kind === 1) {
    c.moveTo(-0.48, 0.49);
    c.bezierCurveTo(-0.72, -0.14, -0.14, -0.56, 0.53, -0.6);
    c.bezierCurveTo(0.54, 0.12, 0.25, 0.62, -0.48, 0.49);
    c.lineTo(0.18, -0.21);
  } else {
    const teeth = kind === 2 ? 12 : 4;
    for (let i = 0; i <= teeth; i++) {
      const a = (TAU * i) / teeth,
        r = kind === 2 && i % 2 ? 0.37 : 0.76;
      const dx = r * Math.sin(a) * (kind ? 1 : 0.69),
        dy = r * Math.cos(a);
      if (i) c.lineTo(dx, dy);
      else c.moveTo(dx, dy);
    }
    c.moveTo(0.14, 0);
    c.arc(0, 0, 0.14, 0, TAU);
  }
  filament(c, tint, 0.066);
  c.restore();
}

/** A single sampled performance split around the creature pass. No timer,
 * simulation writes or retained pose state, even on a skipped or paused bind. */
export function rowanPerformance(s: Scene,plan:FramePlan) {
  const bind=plan.binding;
  const time = plan.time,
    hit = Math.max(plan.hit, 1);
  const elapsed = time / hit;
  const landed = time >= hit;
  const settle = unit(plan.recovery);
  const call = plan.actor === "player" && (plan.striking || plan.casting || plan.id === "entry");
  const kneel = s.battle.phase === "win" && s.battle.reward?.outcome === "bound";
  const release = plan.release > 0 ? plan.release / hit : 0.43;
  const motionClip: RowanClip = bind ? "pact" : kneel ? "greet" : call ? "command" : "idle";
  const sample = bind
    ? elapsed < release
      ? 1 + 28 * unit(elapsed / release)
      : landed
        ? 38 + 7 * settle
        : 29 + 9 * unit((elapsed - release) / (1 - release))
    : kneel
      ? 1 + 41 * unit((s.boundMs ?? 1100) / 1100)
      : call
        ? 1 + 41 * plan.progress
        : 1 + 36 * ((s.clock % 1.2) / 1.2);
  return {motionClip,sample};
}

export function paintRowanPact(
  c: Canvas,
  s: Scene,
  plan: FramePlan,
  motion: Movement,
  foe: Pick<ReturnType<typeof battleArt>,"w"|"h"|"mesh">,
  world?: {palm:{x:number;y:number}; chest:{x:number;y:number}; projectedHeight:number},
) {
  if (plan.hero || s.gate.trial) return;
  const { w, h, reduce, portrait } = s.gate;
  const bind = plan.binding;
  const sheet = s.images[bind ? "cinema_rowan_pact" : "cinema_rowan_commands"];
  if (sheet?.naturalWidth !== 1536 || sheet.naturalHeight !== 1024) return;

  const time = plan.time,
    hit = Math.max(plan.hit, 1);
  const elapsed = time / hit;
  const landed = time >= hit;
  const settle = unit(plan.recovery);
  const success = landed && s.state?.activeAction?.result === "success";
  const call = plan.actor === "player" && (plan.striking || plan.casting || plan.id === "entry");
  const kneel = s.battle.phase === "win" && s.battle.reward?.outcome === "bound";
  const release = plan.release > 0 ? plan.release / hit : 0.43;
  const frame = bind
    ? reduce
      ? 2
      : elapsed < 0.105
        ? 0
        : elapsed < 0.22
          ? 1
          : elapsed < 0.32
            ? 2
            : elapsed < release
              ? 3
              : settle < 0.3
                ? 4
                : 5
    : kneel && reduce
      ? 5
      : reduce
        ? 0
        : kneel
          ? (s.boundMs ?? 999) < 180
            ? 3
            : (s.boundMs ?? 999) < 640
              ? 4
              : 5
          : call
            ? plan.progress < 0.16
              ? 1
              : plan.progress < 0.82
                ? 2
                : 0
            : 0;
  const floor = kneel
    ? portrait
      ? plan.player.y - plan.player.height * 0.48
      : 0.825 * h
    : !plan.active && !portrait
      ? // Put both boots on the raised verge, clear of the fox's sweeping tail.
        Math.min(plan.player.y - plan.player.height * 0.42, h * 0.524)
      : plan.player.y - (bind ? h * 0.066 : plan.player.height * (plan.active ? 0.3 : 0.42));
  const size = world ? world.projectedHeight : kneel
    ? Math.min(floor - plan.safeTop, h * 0.52, w * (portrait ? 0.5 : 0.3))
    : Math.max(
        0,
        Math.min(
          floor - plan.safeTop,
          bind ? 0.57 * h : 0.395 * h,
          w * (bind ? 0.326 : portrait ? 0.245 : 0.215),
        ),
      );
  if (size < 5) return;
  const x =
    w *
    ((kneel
      ? portrait
        ? 0.275
        : 0.15
      : bind
        ? 0.158
        : portrait
          ? 0.132
          : plan.active
            ? 0.116
            : 0.166) +
      plan.track * 0.46);
  const [soleX, soleY] = bind ? sockets[frame] : command[frame];
  const scale = size / 470;
  const left = x - soleX * scale,
    top = floor - soleY * scale;
  c.save();
  if(!world) paintShadow(c, x, floor, size * (bind && frame === 4 ? 0.84 : 0.54), size * 0.6);
  const {motionClip, sample}=rowanPerformance(s,plan);
  const rendered = world ? world.palm :
    !reduce &&
    !s.gate.fast &&
    paintRowanMotion(
      c,
      {
        c: s.images.cinema_rowan_commands,
        p: s.images.cinema_rowan_pact,
      },
      motionClip,
      sample,
      x,
      floor,
      scale,
      bind ? -0.09 * unit((elapsed - 0.2) / 0.25) * (1 - settle) : 0,
    );
  if (!rendered)
    c.drawImage(
      sheet,
      512 * (frame % 3),
      512 * Math.floor(frame / 3),
      512,
      512,
      left,
      top,
      512 * scale,
      512 * scale,
    );
  c.restore();
  if (!bind) return;

  const kind =
    s.battle.catchStone === "thorn_sigil" ? 1 : s.battle.catchStone === "relic_sigil" ? 2 : 0;
  const tint = ["#ffa830", "#6cff91", "#77dbff"][kind];
  const [, , palmX, palmY] = sockets[frame];
  const ax = rendered ? rendered.x : left + scale * palmX,
    ay = rendered ? rendered.y : top + scale * palmY;
  const fx = plan.foe.x + motion.dx,
    fy = plan.foe.y - motion.lift;
  const bx = world?.chest.x ?? fx - (foe.mesh?.chest.x ?? 0);
  const by = world?.chest.y ?? fy + (foe.mesh?.chest.y ?? -foe.h * 0.44);
  const power = unit((elapsed - 0.145) / 0.26);
  const flight = unit((elapsed - release) / Math.max(0.01, 0.58 - release));
  const close = unit((elapsed - 0.78) / 0.22);
  const width = Math.max(1, Math.min(w, h) * 0.0032);
  const radius = Math.min(w * 0.193, Math.max(foe.w * 0.5, foe.h * 0.66));
  const spin = elapsed * TAU;
  const broken = landed && !success;
  const pulses = s.state?.pulsesEmitted ?? 0;

  // A projection of three tilted hoops. Only the front half of each hoop
  // overlays the animal. On rejection each hoop fractures along its depth arc.
  function hoops(front: boolean) {
    if (flight < 1 || reduce) return;
    for (let i = 0; i < 3; ++i) {
      const tilt = kind === 2 ? (i - 1) * 0.91 : (i - 1) * 0.48 + Math.sin(spin + i) * 0.12;
      const r = radius * (1.1 - close * 0.81 + (broken ? settle * 1.45 : 0));
      const step = Math.PI / 32;
      c.beginPath();
      for (let j = 0; j <= 32; ++j) {
        const a = step * j + (front ? 0 : Math.PI);
        const wave = kind === 1 ? 0.09 * Math.sin(a * 6 - spin * 3) : 0;
        const u = Math.cos(a) * r * (1 + wave);
        const v = Math.sin(a) * r * 0.31 + (i - 1) * r * 0.22;
        const px = bx + u * Math.cos(tilt) - v * Math.sin(tilt);
        const py = by + u * Math.sin(tilt) + v * Math.cos(tilt);
        if (!j || (broken && j % 6 === 0)) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
      filament(c, broken ? "#ff714c" : tint, width * (i < pulses ? 1.3 : 0.72));
    }
  }
  if (!reduce && power > 0) {
    c.save();
    c.lineCap = "round";
    c.globalAlpha = 1 - settle;
    c.globalCompositeOperation = "screen";
    light(c, ax, ay, size * (0.14 + 0.12 * power), tint);
    if (flight === 0) {
      for (let i = 0; i < 3; ++i) {
        c.beginPath();
        for (let j = 0; j <= 28; j++) {
          const t = j / 28;
          const a = (i * TAU) / 3 + spin * 2.5 + t * (kind === 2 ? 1.1 : 3.7);
          const r = size * t * (0.44 - 0.22 * power);
          c.lineTo(ax + Math.cos(a) * r, ay + Math.sin(a) * r * 0.78);
        }
        filament(c, tint, width * 0.56);
      }
    } else if (!landed) {
      // The stream fades as the seal closes, staying behind the companion, rooted in the charm.
      c.globalAlpha *= 1 - close;
      for (let i = -1; i <= 1; ++i) {
        c.beginPath();
        for (let j = 0; j <= 40; ++j) {
          const t = (flight * j) / 40;
          const bow = Math.sin(Math.PI * t);
          const flutter = Math.sin(t * TAU * (kind + 1) - spin * 4);
          c.lineTo(mix(ax, bx, t), mix(ay, by, t) + bow * size * (-0.14 + i * (0.095 * flutter)));
        }
        filament(c, tint, width * (i ? 0.9 : 2.3));
      }
      light(
        c,
        mix(ax, bx, flight),
        mix(ay, by, flight) - Math.sin(Math.PI * flight) * size * 0.14,
        size * 0.17,
        tint,
      );
    }
    if (flight === 1) {
      c.globalAlpha = 1 - settle;
      light(c, bx, by, radius * 1.38, tint);
      hoops(false);
    }
    c.restore();
    rune(c, ax, ay, size * 0.05, tint, kind);
  }

  return {
    foreground() {
      if (!reduce && flight < 1) return;
      c.save();
      c.lineCap = "round";
      c.globalAlpha = 1 - settle * settle;
      if (!reduce) {
        c.globalCompositeOperation = "screen";
        hoops(true);
        for (let i = 0; i < 24; i++) {
          const a = i * 2.4 + spin * (kind + 1);
          const r =
            radius *
            ((1 - close) * (0.84 + 0.32 * Math.sin(7 * i)) + 0.22 + (broken ? settle * 2 : 0));
          const dx = bx + Math.cos(a) * r,
            dy = by + Math.sin(a) * r * 0.69;
          const d = width * ((i % 3) + 1);
          c.fillStyle = i % 2 ? tint : "#fffce9";
          c.fillRect(dx - d * 0.5, dy - d * 0.5, d, d);
        }
        c.globalCompositeOperation = "source-over";
      }
      if (broken) {
        c.strokeStyle = "#ff925b";
        c.lineWidth = width * 2;
        for (let i = 0; i < 2; ++i) {
          c.beginPath();
          c.arc(
            bx + (i ? 1 : -1) * radius * 0.18,
            by,
            radius * 0.22,
            i ? -1 : Math.PI - 1,
            i ? 1 : Math.PI + 1,
          );
          c.stroke();
        }
      } else if (reduce || close > 0) {
        rune(c, bx, by, radius * (reduce ? 0.26 : 0.32 * close), tint, kind);
      }
      c.restore();
    },
  };
}

// Shoulder cut-in. Match the wrist and the plant on the six painted master poses.
export function drawSignal(c: Canvas, s: Scene, p: FramePlan) {
  const t = p.time - 1100,
    { w, h, portrait } = s.gate;
  const commands = s.images.cinema_rowan_commands,
    pact = s.images.cinema_rowan_pact;
  const sheet = t < 142 ? commands : pact;
  if (!sheet?.naturalWidth) {
    paintRowanPact(c, s, p, { pose: "watch", lift: 0, dx: 0, opacity: 1 }, {
      w: 0,
      h: 0,
    } as ReturnType<typeof battleArt>);
    return;
  }
  const frame = t < 300 ? 0 : t < 530 ? 1 : t < 705 ? 2 : t < 815 ? 3 : 4;
  const [foot, sole, hand, v] = sockets[frame]!;
  const k =
    (Math.min(w * (portrait ? 1.04 : 0.68), h * (portrait ? 1.01 : 1.29)) *
      (1 + 0.075 * unit(t / 1050))) /
    512;
  const cx = w * (portrait ? 0.42 : 0.39),
    floor = h * (portrait ? 0.47 : 0.56) + k * 260;
  const l = cx - k * foot,
    top = floor - k * sole;
  c.save();
  const rendered =
    !s.gate.reduce &&
    !s.gate.fast &&
    paintRowanMotion(
      c,
      { c: commands, p: pact },
      "signal",
      1 + 30 * unit(t / 1050),
      cx,
      floor,
      k,
      0.2 * Math.sin((Math.PI * t) / 1050),
    );
  if (!rendered)
    c.drawImage(
      sheet,
      (frame % 3) * 512,
      Math.floor(frame / 3) * 512,
      512,
      512,
      l,
      top,
      512 * k,
      512 * k,
    );
  if (t >= 300) {
    const x = rendered ? rendered.x : l + hand * k,
      y = rendered ? rendered.y : top + v * k,
      glow = unit((t - 300) / 420);
    c.globalCompositeOperation = "screen";
    light(c, x, y, k * (36 + 65 * glow), "#fa9415");
    c.translate(x, y);
    c.rotate(t * 0.0027);
    rune(c, 0, 0, k * (13 + glow * 14), "#ffd275", 0);
    for (let i = 0; i < 21; i++) {
      const a = i * 2.4,
        r = k * (29 + ((i * 73 - t * 0.16 + 310) % 117));
      c.fillStyle = "#ffdb78";
      c.beginPath();
      c.arc(Math.cos(a) * r, Math.sin(a) * r, k * (1 + (i % 3)), 0, TAU);
      c.fill();
    }
    if (t > 850) {
      c.rotate(-t * 0.0027);
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(
        0.11 * w,
        0.08 * h,
        0.62 * w * unit((t - 850) / 180),
        0.6 * h * unit((t - 850) / 180),
      );
      filament(c, "#ffab34", k * 4);
    }
  }
  c.restore();
}
