import type { MapDef } from "../types.ts";
import { poseAt, poseFrame, type Atlas } from "./pose-art.ts";
import { studies } from "./pose-art.generated.ts";

// Each cut is registered to one painted patch of water, including its
// stones and stems. A footprint on the bank is separate from the impact.
type Shore = {
  step: readonly [number, number];
  water: readonly [number, number];
  clip: string;
};
const banks = new Map<string, Shore[]>([
  ["crownpool", [
    { step: [8, 7], water: [8, 6], clip: "spring" },
    { step: [6, 7], water: [6, 6], clip: "stones" },
  ]],
  ["mirefen", [
    { step: [9, 7], water: [9, 6], clip: "reed" },
    { step: [10, 7], water: [10, 8], clip: "pier" },
  ]],
  ["westroad", [{ step: [12, 5], water: [12, 4], clip: "brook" }]],
  ["reedcrypt_reservoir", [{ step: [6, 7], water: [5, 7], clip: "canal" }]],
  ["briar_road", [{ step: [9, 19], water: [8, 19], clip: "seep" }]],
]);

export function hasShoreRipples(mapId: string): boolean {
  return banks.has(mapId);
}

function wet(map: MapDef, bank: Shore): boolean {
  const [x, y] = bank.water;
  // Stone Seep is shallow runoff under the daylight Dewslime. Use the
  // actual habitat object so the effect leaves with it at dusk.
  if (bank.clip === "seep") return map.objects.some(o =>
    o.id === "briar_seep" && o.sprite === "dewslime" && o.x === x && o.y === y);
  return map.ground[y]?.[x] === "w";
}

type Wave = { map: string; bank: Shore; start: number; duration: number; frames: Atlas["clips"][string] };

/** At most two neighboring rings, driven entirely by the existing render clock. */
export class ShoreRipples {
  private readonly active: Wave[] = [];

  clear(): void {
    this.active.length = 0;
  }

  step(map: MapDef, x: number, y: number, now: number): void {
    const bank = banks.get(map.id)?.find(b => b.step[0] === x && b.step[1] === y);
    if (!bank || !wet(map, bank)) return;
    const frames = studies.ripples?.clips[bank.clip];
    if (!frames?.length) return;
    const duration = frames.reduce((sum, frame) => sum + frame[2], 0);
    const prior = this.active.findIndex(w => w.bank === bank);
    if (prior >= 0) this.active.splice(prior, 1);
    if (this.active.length === 2) this.active.shift();
    this.active.push({ map: map.id, bank, start: now, duration, frames });
  }

  paint(ctx: CanvasRenderingContext2D, images: Readonly<Record<string, HTMLImageElement>>,
    map: MapDef, cameraX: number, cameraY: number, now: number): void {
    for (let i = this.active.length - 1; i >= 0; --i) {
      const { map: id, bank, start, duration, frames } = this.active[i]!;
      const age = now - start;
      if (id !== map.id || age < 0 || age >= duration || !wet(map, bank)) {
        this.active.splice(i, 1);
        continue;
      }
      const frame = poseAt(frames, age);
      const cel = poseFrame(images, "ripples", bank.clip, frame);
      if (cel) ctx.drawImage(cel, bank.water[0] * 32 - cameraX, bank.water[1] * 32 - cameraY);
    }
  }
}
