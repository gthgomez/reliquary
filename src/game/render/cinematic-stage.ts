import {battle33} from "./stage33.ts";
import {trailLight} from "./magic33.ts";
import type { BattleActorAnchors } from "./battle-creature-anim.ts";
import { opening } from "./road-opening.ts";
import { paintRowanPact } from "./rowan-pact.ts";
import { paintDuelGround, impactWake } from "./duel-ground.ts";
import { drawRoad, nearVerge } from "./road-stage.ts";
import type { BattleState, Beast } from "../types.ts";
import type { BattlePresentationState } from "./battle-presentation.ts";
import { directBattle, shotLayout, type BattleGate, type FramePlan } from "./battle-director.ts";
import { battleArt, drawActor, paintShadow } from "./battle-art.ts";
import { registerDuel } from "./duel-actor.ts";
import { paintVictory } from "./cinematic-effects.ts";
import { CINE_RIG } from "./cine-rig.ts";
import { paintLandscape } from "./landscape.ts";
import { poseFrame } from "./pose-art.ts";
import { paintBattleBackdrop, type BattleLayout } from "./battle-scene.ts";
import { computeBattleStageGeometry, reportBattleStageGeometry } from "./battle-stage-geometry.ts";
import { battleAnimDurationMs, paintBattleProfileVisual, paintGustProjectile, sampleBattleAnim } from "./battle-creature-anim.ts";

type Canvas = CanvasRenderingContext2D;
type Images = Readonly<Record<string, HTMLImageElement>>;
export type Scene = {
  battle: BattleState; gate: BattleGate; state?: BattlePresentationState; base: BattleLayout;
  player: Beast; foe: Beast; images: Images; map: string; clock: number;
  boundMs?: number; victoryMs?: number; playerAlpha: number; foeAlpha: number;
};

function backdrop(ctx: Canvas, s: Scene, plan: FramePlan) {
  const { images, map, battle, base, gate: g } = s;
  const { w, h } = g;
  const road = map === "briar_road";
  const key = g.trial ? "thornkeep" : road ? plan.active ? "crossing" : "briar-road" : null;
  const plate = key && images["cinema_" + key];
  if (!plate) {
    const ground = plan.foe.y + (plan.player.y - plan.foe.y) * (g.dockLeft > .5 ? .31 : .5);
    if (!paintLandscape(ctx, images, map, battle.bg, w, h, ground)) {
      const image = (road && images.bg_briar_road) || images["bg_" + battle.bg] || images.bg_grass;
      paintBattleBackdrop(ctx, w, h, base, battle.bg, image);
    }
    return;
  }

  const entry = plan.id === "entry" || plan.id === "switch-in";
  const push = g.reduce ? 1 : road && plan.tracking ? 1.20 : plan.hero ? 1.64 + .09 * plan.progress : 1 + (entry ? .096 * (1 - plan.progress) ** 2 : 0);
  // A tall handset can crop the lower part of the painting behind the dock.
  // Keep the crown of the arch and a continuous road under both actors.
  const visible = plan.active || g.dockLeft > .5 ? h : Math.min(h, g.dock + h * .14);
  const scale = Math.max(w / plate.naturalWidth, visible / plate.naturalHeight) * push;
  const dw = plate.naturalWidth * scale, dh = plate.naturalHeight * scale;
  const aimX = plan.hero ? plan.hero === "player" ? .31 : .71 : road && !plan.active ? .565 : .5;
  const x = (w - dw) * aimX + (road ? plan.track * w : 0);
  const y = (visible - dh) * (plan.hero ? .73 : .52);
  ctx.fillStyle = "#0d100d";
  ctx.fillRect(0, 0, w, h);
  if (!road || g.trial || !drawRoad(ctx, plate, g, plan, s.clock, x, y, dw, dh)) {
    ctx.drawImage(plate, x, y, dw, dh);
  }
  if (visible < h || plan.hero) {
    const shade = ctx.createLinearGradient(0, 0, 0, visible);
    shade.addColorStop(0, "#11152b33");
    shade.addColorStop(.74, "#14162300");
    shade.addColorStop(1, visible < h ? "#0d100d" : "#12091f57");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
  }

  if (g.trial && !plan.hero) {
    const mark = CINE_RIG.trial.cael;
    const u = x + dw * mark.x, v = y + dh * .446;
    const size = Math.min(h * mark.h, v - g.status - 2);
    const greeting = !g.reduce && (entry || (plan.active && s.state?.activeAction?.actor?.side === "foe"));
    const sheet = images.cinema_heralds;
    if (size > 10 && sheet?.naturalWidth === 1024 && sheet.naturalHeight === 1024) {
      const [sx, sy, sw, sh] = greeting ? [541,544,392,449] : [117,543,283,448];
      const width = size * sw / sh;
      // His extended arm changes the bounding box. Keep his boots on the dais.
      const center = u - width * (greeting ? .615 : .5);
      paintShadow(ctx, u, v, size * .54, size * .69);
      ctx.drawImage(sheet, sx, sy, sw, sh, center, v - size, width, size);
    } else {
      const index = greeting ? Math.min(19, Math.floor(plan.progress * 20)) : 0;
      const image = poseFrame(images, "wardenCael", greeting ? "greet_down" : "idle_down", index);
      if (size > 10 && image) {
        paintShadow(ctx, u, v, size * .54, size * .69);
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(image, u - size * .40, v - size, size * .8, size);
        ctx.restore();
      }
    }
    const impact = s.state?.phase === "impact";
    for (const side of [.382, .626]) {
      const px = x + dw * side, py = y + dh * .327;
      const r = dh * (g.reduce ? .094 : .09 + (impact ? .081 : 0) + .009 * Math.sin(15 * s.clock + side * 31));
      const glow = ctx.createRadialGradient(px, py, 0, px, py, r);
      glow.addColorStop(0, "#ffde63a8");
      glow.addColorStop(1, "#ff7b2000");
      ctx.fillStyle = glow;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
    }
  }
  if (g.reduce) return;
  for (let i = 0; i < 32; i++) {
    const a = (i * .7159 + s.clock * (.031 + .007 * (i % 4))) % 1;
    const px = w * ((.61 * i + .038 * Math.sin(i + a * 5) + 1) % 1);
    const py = visible * (.81 - a * .67);
    const radius = h * (.0016 + .00075 * (i % 3));
    ctx.fillStyle = i % 3 ? "#ffdf8460" : "#fffecdab";
    ctx.fillRect(px, py, radius, radius);
  }
}

function binder(ctx: Canvas, s: Scene, plan: FramePlan) {
  if (!plan.binding || s.gate.reduce) return;
  const { w, h, portrait } = s.gate;
  const advance = (1 - Math.min(1, plan.progress * 5)) ** 2;
  const x = w * (.143 - advance * .066);
  const y = plan.player.y - (portrait ? h * .068 : 0);
  const height = Math.min(.54 * h, w * (portrait ? .35 : .26), y - plan.safeTop);
  if (height < 1) return;
  const sheet = s.images.cinema_heralds;
  if (sheet?.naturalWidth === 1024 && sheet.naturalHeight === 1024) {
    const reach = plan.progress > .12;
    const [sx, sy, sw, sh] = reach ? [563,77,423,381] : [69,41,356,436];
    const scale = height / 436;
    const width = sw * scale, tall = sh * scale;
    const left = x - width * .5, top = y - tall;
    paintShadow(ctx, x, y, width * .87, height * .7);
    ctx.drawImage(sheet, sx, sy, sw, sh, left, top, width, tall);
    return { x: left + width * (reach ? .96 : .61), y: top + tall * (reach ? .24 : .48) };
  }
  const n = Math.min(19, Math.floor(plan.progress * 20));
  const cast = poseFrame(s.images, "rowanJ", "reach_right", n);
  if (!cast) return;
  paintShadow(ctx, x, y, height * .45, height * .6);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(cast, x - height * .3375, y - height, height * .675, height);
  ctx.restore();
  return { x: x + height * .10, y: y - height * .422 };
}

export function paintCinematicStage(ctx: Canvas, scene: Scene) {
  // The introduction exposes only Skip. Ignore layout readings from the
  // previous encounter until the command panel actually exists.
  if (scene.battle.phase === "intro" && scene.map === "briar_road") {
    const gate = scene.gate;
    scene = { ...scene, gate: { ...gate, status: 0, dock: gate.h, dockLeft: 1 } };
  }
  const { state, battle: b, base, player, foe, gate: g, clock, images } = scene;
  const { w, h } = g;
  let plan: FramePlan = directBattle(g, state);
  if (plan.binding) plan.sigil = b.catchStone ?? undefined;
  const stage=battle33(scene,plan);
  if(stage){
    const {a,d}=stage;
    const place=(actor:BattleActorAnchors)=>({x:actor.x+actor.w*.5,y:actor.y+actor.h,height:actor.h,maxW:actor.w});
    const layout=shotLayout(base,{...plan,player:place(a),foe:place(d)},g,a,d);
    reportBattleStageGeometry(w,h,computeBattleStageGeometry(w,h,layout,b.phase));
    ctx.save();
    ctx.imageSmoothingEnabled=true;
    ctx.drawImage(stage.surface,0,0,w,h);
    trailLight(ctx,scene,plan,stage);
    const pact=plan.binding&&d.chest ? paintRowanPact(ctx,scene,plan,{dx:0,lift:0,pose:"watch",opacity:1},d,
       {palm:stage.palm,chest:d.chest,projectedHeight:stage.height}) : undefined;
    return finishShot(ctx,scene,plan,a,d,pact,undefined,true);
  }
  if (plan.id === "entry" && plan.end === 5200 && !g.reduce && !g.fast) {
    if (plan.time < 4500 && opening(ctx,scene,plan)) {
      return {player:{cx:plan.player.x,cy:plan.player.y},foe:{cx:plan.foe.x,cy:plan.foe.y}};
    }
    plan = directBattle(g);
  }
  const joined = b.phase === "win" && b.reward?.outcome === "bound";
  const greet = joined && scene.map === "briar_road" && foe.speciesId === "gutterrat"
    && images.cinema_rowan_commands?.naturalWidth === 1536;
  // Move the far mark down the road on wide command shots. Respect the
  // measured status band and dock in small landscape windows.
  if (!plan.active && !g.portrait && g.dockLeft > .5 && !joined &&
      scene.map === "briar_road" && foe.speciesId === "gutterrat") {
    const y = Math.min(.59 * h, g.dock - .024 * h);
    plan.foe = { ...plan.foe, x: .704 * w, y, height: Math.max(1, Math.min(y - plan.safeTop, .304 * h)) };
  }
  if (greet) {
    // A two-shot at the new companion's eye level. Use the original
    // opponent's rig so palette, markings and breathing all survive.
    const approach = g.reduce ? 0 : Math.max(0, 1 - (scene.boundMs ?? 900) / 720) ** 2;
    plan.foe = { x: w * ((g.portrait ? .655 : .371) + .07 * approach),
      y: g.portrait ? plan.player.y - plan.player.height*.48 : .825*h,
      height: Math.min(.232*h, .21*w), maxW: (g.portrait ? .38 : .215)*w };
  }
  const p = battleArt(images, player, "player", g, plan, clock * 1000, b.animElapsedMs, scene.victoryMs);
  const f = battleArt(images, foe, "foe", g, plan, clock * 1000, b.animElapsedMs);
  const layout = shotLayout(base, plan, g, p, f);
  const geometry = computeBattleStageGeometry(w, h, layout, b.phase);
  const pm = plan.moveActor("player", p.w, f.w), fm = plan.moveActor("foe", f.w, p.w);
  if (plan.actor === "player") registerDuel(plan, g, pm, p.mesh, f.mesh);
  else registerDuel(plan, g, fm, f.mesh, p.mesh);
  const corridor = { x: 0, y: g.status, w, h: Math.max(1, h - g.status) };
  geometry.animCorridor = corridor;
  geometry.cosmeticOffset = { player: {dx: pm.dx, dy: -pm.lift}, foe: {dx: fm.dx, dy: -fm.lift} };
  reportBattleStageGeometry(w, h, geometry);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  backdrop(ctx, scene, plan);
  paintDuelGround(ctx, scene, plan, pm, fm);
  const pact = scene.map === "briar_road" ? paintRowanPact(ctx, scene, plan, fm, f) : undefined;
  const pactOrigin = pact ? undefined : binder(ctx, scene, plan);
  // Cross the depth order on the cut to the side camera, before silhouettes
  // overlap. A bite should never disappear behind the companion's neck.
  const drawFoe = () => drawActor(ctx, f, plan, fm, greet ? 1 : joined ? 0 : scene.foeAlpha, clock, g.reduce);
  const drawPlayer = () => drawActor(ctx, p, plan, pm, greet ? 0 : scene.playerAlpha, clock, g.reduce);
  const [playerAnchor, foeAnchor] = plan.striking && plan.actor === "foe" && plan.active
    ? [drawPlayer(), drawFoe()] : [drawFoe(), drawPlayer()].reverse();
  return finishShot(ctx,scene,plan,playerAnchor,foeAnchor,pact,pactOrigin,false);
}

function finishShot(ctx:Canvas,scene:Scene,plan:FramePlan,playerAnchor:BattleActorAnchors,foeAnchor:BattleActorAnchors,
  pact:ReturnType<typeof paintRowanPact>,pactOrigin:ReturnType<typeof binder>,shared:boolean) {
  const {gate:g,battle:b,state,clock}=scene;
  const {w,h}=g;
  const corridor = { x: 0, y: g.status, w, h: Math.max(1, h - g.status) };
  const center = (a: BattleActorAnchors) => ({ cx: a.x + a.w / 2, cy: a.y });
  const centers = { player: center(playerAnchor), foe: center(foeAnchor) };
  impactWake(ctx, scene, plan, plan.actor === "player" ? foeAnchor : playerAnchor);
  pact?.foreground();
  if (b.animCue && !(pact && plan.binding)) {
    const cue = b.animCue;
    const durationMs = battleAnimDurationMs(cue, g.reduce);
    const motion = sampleBattleAnim(cue, b.animElapsedMs, corridor, centers, { reducedMotion: g.reduce });
    if (motion.projectile) paintGustProjectile(ctx, motion.projectile);
    paintBattleProfileVisual(ctx, { cue, elapsedMs: b.animElapsedMs, durationMs, corridor,
      playerAnchor, foeAnchor, reducedMotion: g.reduce, presentation: state, pactOrigin,
      environment: scene.map === "briar_road" ? "briar-road" : undefined });
  }
  if (!shared && scene.map === "briar_road" && !g.trial && !plan.hero) nearVerge(ctx, g, plan, clock);
  if (scene.victoryMs != null) paintVictory(ctx, playerAnchor, scene.victoryMs, g.reduce);
  if (plan.active && !g.reduce) {
    ctx.fillStyle = "#100f14";
    ctx.fillRect(0, 0, w, .018 * h);
    ctx.fillRect(0, h * .96, w, .04 * h);
  }
  ctx.restore();
  // In the reaction close-up the crown sits directly against the top
  // plates. Park the number in the open space in front of the face.
  if (plan.hero) {
    const actor = plan.hero === "foe" ? foeAnchor : playerAnchor;
    const edge = plan.hero === "foe" ? actor.x : actor.x + actor.w;
    centers[plan.hero] = {
      cx: Math.max(w * .12, Math.min(w * .88, edge)),
      cy: actor.y + actor.h * .27,
    };
  }
  return centers;
}
