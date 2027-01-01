import type { Beast } from "../types.ts";
import { morphologyVisualScale } from "../systems/morphology.ts";
import { type BattleAnimSide as Side, type BattleActorAnchors } from "./battle-creature-anim.ts";
import { type FramePlan, type BattleGate, type Movement, type Pose } from "./battle-director.ts";
import { actionPose, battleCreature } from "./pose-art.ts";
import { measureSpriteAlphaBounds, FULL_SPRITE_BOUNDS } from "./sprite-bounds.ts";
import { duelActor, type DuelActor } from "./duel-actor.ts";

// Opaque bounds in the four 512px AGES cells. Hand sockets below are relative
// to the cropped drawing, before mirroring. A side cut never shears an idle cel.
type Crop = readonly [number, number, number, number];
const frames: Record<string, Record<Pose, Crop>> = {
  emberkit: { watch: [19,73,447,379], prepare: [521,77,476,363], release: [18,642,475,257], recoil: [529,640,478,261] },
  mirewhelp: { watch: [78,95,373,323], prepare: [565,111,403,295], release: [39,632,461,284], recoil: [570,652,386,253] },
  briarling: { watch: [102,10,282,465], prepare: [602,19,351,458], release: [16,590,468,370], recoil: [640,558,257,408] },
  ironnewt: { watch: [86,192,359,236], prepare: [550,214,424,191], release: [75,676,377,206], recoil: [615,648,334,278] },
  chapelite: { watch: [104,92,330,355], prepare: [568,150,394,271], release: [70,607,392,282], recoil: [588,589,372,341] },
  keepdrake: { watch: [60,100,418,329], prepare: [540,153,457,262], release: [41,617,434,248], recoil: [579,599,367,342] },
  gutterrat: { watch: [79,91,355,295], prepare: [552,132,401,230], release: [28,612,454,258], recoil: [568,556,423,379] },
};
export const CINEMA_CAST = Object.keys(frames);

type Images = Readonly<Record<string, HTMLImageElement>>;
type Art = {
  id: string; side: Side; w: number; h: number; flip: boolean;
  image?: HTMLImageElement | HTMLCanvasElement; crop?: Crop; pose: Pose;
  envelope?: typeof FULL_SPRITE_BOUNDS; mount?: readonly [number, number]; moonlit: boolean;
  mesh?: DuelActor;
};

export function battleArt(images: Images, beast: Beast, side: Side, g: BattleGate,
  plan: FramePlan, ms: number, elapsed: number, victoryMs?: number): Art {
  const id = beast.speciesId;
  const mark = plan[side];
  const ally = side === "player";
  const sheet = images["cinema_" + id];
  const poses = sheet?.naturalWidth === 1024 && sheet.naturalHeight === 1024 ? frames[id] : undefined;
  const movement = plan.moveActor(side, 0, 0);
  let pose = movement.pose;
  // The newt's painted water at release is specific to its jet.
  if (id === "mirewhelp" && pose === "release" && plan.id !== "torrent") pose = "prepare";
  const facingLeft = id === "gutterrat" || id === "ironnewt" || id === "chapelite" || id === "keepdrake";
  if (!facingLeft && pose === "watch" && (plan.active || !ally)) pose = "prepare";
  const size = Math.max(35 * (g.pixelRatio ?? 1), mark.height * morphologyVisualScale(beast.morphology));
  const limits = Math.max(1, mark.y - plan.safeTop);
  const moonlit = beast.palette === "moonlit";
  const mesh = duelActor(id, side, g, plan, size, ms, victoryMs);
  if (mesh) return { id, side, pose, w: mesh.w, h: mesh.h, flip: !ally, moonlit, mesh };
  if (sheet && poses) {
    const crop = poses[pose];
    const flip = ally === facingLeft;
    // A crouch or leap retains the actor's physical scale; never expand a
    // crouching body vertically to match the full height of its ready pose.
    const relativeHeight = crop[3] / poses.watch[3];
    const scale = Math.min(mark.maxW / crop[2], limits / crop[3],
      size * Math.min(1.14, relativeHeight) / crop[3]);
    const mount: [number, number] = id === "emberkit" ? (pose === "release" ? [.90,.52] : [.91,.25])
      : id === "mirewhelp" ? (pose === "release" ? [.75,.37] : [.98,.30])
      : id === "briarling" ? [.85,.23] : id === "chapelite" ? [.09,.53]
      : id === "ironnewt" ? [.07,.56] : id === "keepdrake" ? [.08,.52] : [.20,.59];
    return { id, side, pose, w: crop[2] * scale, h: crop[3] * scale, flip, image: sheet, crop, mount, moonlit };
  }

  const key = (pose === "release" || pose === "prepare") && plan.id
    ? actionPose(plan.id, elapsed) : undefined;
  const cel = battleCreature(images, id, ms + (ally ? 370 : 0), key, g.reduce);
  const image = cel?.source ?? images["sprite_" + id];
  const bounds = cel?.bounds ?? measureSpriteAlphaBounds(image) ?? FULL_SPRITE_BOUNDS;
  const aspect = (bounds.w * (image?.width || 1)) / Math.max(.001, bounds.h * (image?.height || 1));
  const h = Math.min(size, limits, mark.maxW / aspect);
  return { id, side, w: aspect * h, h, pose, image, envelope: bounds, flip: ally, moonlit };
}

export function paintShadow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w * .63, Math.max(2, h * .095));
  const shade = ctx.createRadialGradient(0, 0, .08, 0, 0, 1);
  shade.addColorStop(0, "#160b11cc");
  shade.addColorStop(.57, "#20131cab");
  shade.addColorStop(1, "#20131c00");
  ctx.fillStyle = shade;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

export function drawActor(ctx: CanvasRenderingContext2D, art: Art, plan: FramePlan, motion: Movement,
  opacity: number, time: number, reduce: boolean): BattleActorAnchors {
  const { w, h, image, crop, flip, side, mount } = art;
  const mark = plan[side];
  const cx = mark.x + motion.dx;
  if (art.mesh) {
    const m = art.mesh;
    const sign = flip ? -1 : 1;
    const floor = mark.y - motion.lift;
    const place = (p: {x: number; y: number}) => ({ x: cx + sign*p.x, y: floor + p.y });
    if (opacity * motion.opacity > 0) {
      ctx.save();
      ctx.globalAlpha *= motion.opacity * opacity;
      paintShadow(ctx, cx + sign*m.body, mark.y + m.floor, w * .78, h);
      ctx.translate(cx, floor);
      ctx.scale(sign, 1);
      if (art.moonlit) ctx.filter = "hue-rotate(95deg) saturate(1.35) brightness(1.15)";
      ctx.drawImage(m.canvas, 0, 0, m.sw, m.sh, m.x, m.y, w, h);
      if (art.id === "emberkit") {
        const r = w * (.22 + (reduce ? 0 : .014*Math.sin(time*9)));
        const { x: tx, y: ty } = m.tail;
        const light = ctx.createRadialGradient(tx, ty, 0, tx, ty, r);
        light.addColorStop(0, "#ffdb4a92");
        light.addColorStop(1, "#ff560000");
        ctx.fillStyle = light;
        ctx.fillRect(tx - r, ty - r, r * 2, r * 2);
        if (!reduce) for (let i = 0; i < 10; ++i) {
          const life = (i*.41 + time*(.75 + i*.047)) % 1;
          ctx.fillStyle = i%3 ? "#ffc153" : "#fff2aa";
          ctx.globalAlpha = motion.opacity * opacity * (1 - life);
          ctx.fillRect(tx + w*.063*Math.sin(i*7 + life*4), ty - h*life*.49, w*.008, w*.011);
        }
      }
      ctx.restore();
    }
    return { side, x: cx + (flip ? -m.x - w : m.x), y: floor + m.y, w, h,
      mouth: place(m.mouth), chest: place(plan.striking ? m.guard : m.chest) };
  }
  const x = cx - w / 2;
  const y = mark.y - h - motion.lift;
  const mouth = mount && { x: x + w * (flip ? 1 - mount[0] : mount[0]), y: y + h * mount[1] };
  if (image && opacity > 0 && (!plan.hero || plan.hero === side)) {
    ctx.save();
    ctx.globalAlpha *= motion.opacity * opacity;
    const footX = cx + (art.id === "emberkit" ? w * (flip ? -.108 : .108) : 0);
    paintShadow(ctx, footX, mark.y - h * .021, w * .88, h);
    ctx.translate(flip ? x + w : x, y);
    if (flip) ctx.scale(-1, 1);
    if (art.moonlit) ctx.filter = "hue-rotate(95deg) saturate(1.35) brightness(1.15)";
    if (crop) ctx.drawImage(image, ...crop, 0, 0, w, h);
    else {
      // The existing pose sheets share one registered envelope across poses.
      // Respect that envelope so idle ears never pull the feet off the ground.
      const b = art.envelope ?? FULL_SPRITE_BOUNDS;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, -b.x * w / b.w, -b.y * h / b.h, w / b.w, h / b.h);
    }
    if (art.id === "emberkit" && crop && !reduce) {
      const r = h * (.29 + .019 * Math.sin(time * 7));
      const ty = h * (art.pose === "watch" ? .49 : .39);
      const glow = ctx.createRadialGradient(.14 * w, ty, 1, .14 * w, ty, r);
      glow.addColorStop(0, "#ffd64370");
      glow.addColorStop(1, "#ff460000");
      ctx.fillStyle = glow;
      ctx.fillRect(.14 * w - r, ty - r, r * 2, r * 2);
      ctx.fillStyle = "#ffdd64";
      for (let i = 0; i < 9; ++i) {
        const k = (time * (.74 + i * .045) + i * .37) % 1;
        ctx.globalAlpha = opacity * motion.opacity * (1 - k);
        ctx.fillRect(w * (.12 + Math.sin(i * 43 + k * 3) * .07), ty - h * k * .61, h * .009, h * .013);
      }
    }
    ctx.restore();
  }
  return { side, x, y, w, h, mouth };
}
