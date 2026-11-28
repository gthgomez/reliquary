import { AssetPriority, type AssetScheduler } from "./asset-scheduler.ts";
import { collectGameAssets } from "./assets.ts";
import type { ReliquaryGame } from "./engine.ts";

/** Pure engine fixtures isolate gameplay logic from HTTP, decoding and UI timing. */
export async function bootWithTestArtwork(game: ReliquaryGame, canvas: HTMLCanvasElement): Promise<void> {
  await game.boot(canvas, async () => ({ image: {} as HTMLImageElement, source: "blob:fixture" }));
  const { art } = game as unknown as { art: AssetScheduler };
  await art.prepare(collectGameAssets().map(({ key }) => key), AssetPriority.Startup);
}
