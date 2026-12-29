import { activeMarks } from "./study-walk.ts";
// Original 16px keepsakes. The world and reward panel sample the same pixels.
const inks: Record<string, string> = {
  k: "#271827", b: "#693848", r: "#b75238", o: "#f68b38", g: "#edb84f",
  y: "#ffe58a", w: "#fffbe7", d: "#144451", t: "#1e897e", m: "#52e0bb",
  l: "#aaffdc", v: "#603876", p: "#ab63ca", a: "#f0adf6", s: "#84bcc9",
};

const icons: Record<string, string[]> = {
  tonic: [
    "      kkkk", "     kyggbk", "     krrrbk", "    kwssssdk",
    "     kdwwdk", "     kwssdk", "    kwssssdk", "   kwllllttdk",
    "  kwllmwmtttdk", "  kwmmmwmtttdk", "  kslwwwwwttdk", "  kslmmwmtttdk",
    "   ktmmwmttdk", "    kdtttddk", "     kkkkkk",
  ],
  greater_tonic: [
    "       kk", "     kkyykk", "    kyggggbk", "     krrrbk",
    "    kwyyyygk", "     kwpsvk", "   kkwwaapvkk", "  kwwaaappppvk",
    "  kwaapwwpppvk", " kwwpppyypppvvk", " kygbyyyyyybggk", " kgpbppyypvvvbk",
    "  kvpppwwpvvbk", "   kbvpappvbk", "    kgyyyyggk", "     kkkkkk",
  ],
  thorn_sigil: [
    "       kk", "      kyyk", "  k  kgmmgk  k", "  kmkgmllmtkmk",
    "  ktmmlddlmmtk", "   ktldggdltk", "  kgmdgyygdmgk",
    " kymdgywwygdmyk", " kgmdggyyggdmgk", "  ktmdggggdmtk",
    "   ktldggdltk", "  kttmlddlmttk", "  kdkgtmmtgkdk", "  k  kgttgk  k",
    "      kggk", "       kk",
  ],
  relic_sigil: [
    "       kk", "      kwyk", "  kk kygogk kk", " kyykgvvvvgkyyk",
    "  kygvpaapvgyk", "  kgvpawwapvgk", " kygvawwwwavgyk",
    "kyggvpawwapvggyk", "koggkvpaapvkggok", " kgvgkvppvkgvgk",
    "  kgvgkvvkgvgk", "  kyggkkkkggyk", " kygkkgyygkkgyk", "  kk  kggk  kk",
    "      kyok", "       kk",
  ],
  phoenix_ash: [
    "          k", "       k kok", "      kokgyk",
    "      kyygwk k", "   k kryywwkkok", "  kokroywwwyok",
    "  kroryywwygok", "   korywwwyok", "  krorywwygok", "  krogywyork",
    "   krgwyork", "  kkgyork", " kgygkk  kgk", " kgkk  k  k", "kk    kgk", "       k",
  ],
};

export function paintReward(ctx: CanvasRenderingContext2D, item: string, size = 16) {
  const rows = icons[item];
  if (!rows) return;
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ink = inks[row[x]!];
      if (ink) {
        ctx.fillStyle = ink;
        const left = Math.round(x * size / 16), top = Math.round(y * size / 16);
        ctx.fillRect(left, top, Math.round((x + 1) * size / 16) - left, Math.round((y + 1) * size / 16) - top);
      }
    }
  });
}

// Chest-local coordinates use one 32px tile. Infinity means a settled, empty chest.
export function paintTreasure(ctx: CanvasRenderingContext2D, x: number, y: number,
  elapsed: number | null, item?: string) {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  const rect = (color: string, left: number, top: number, w: number, h: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(left, top, w, h);
  };
  const ink = "#251727", brass = "#ce8633", gleam = "#ffda75";
  const t = elapsed ?? 0;
  const opening = Math.max(0, Math.min(1, (t - 120) / 300));
  const hinge = Math.sin(opening * Math.PI / 2);
  const lift = Math.round(10 * hinge);
  const flash = item ? Math.max(0, 1 - Math.abs(t - 440) / 350) : 0;
  const star = (sx: number, sy: number, size: number) => {
    rect(gleam, sx - size, sy, size * 2 + 1, 1);
    rect(gleam, sx, sy - size, 1, size * 2 + 1);
    rect("#fffde2", sx, sy, 1, 1);
  };
  rect("#180e2188", 2, 27, 28, 4);
  const chest = activeMarks()?.chest_baked[Math.round(opening * 9)];
  if (chest) {
    ctx.drawImage(chest, -1, 0, 34, 34);
  } else {
    rect(ink, 4, 14, 24, 16);
    rect("#623035", 5, 15, 22, 13);
    for (const row of [18, 22, 26]) {
      rect("#a74c30", 6, row, 20, 2);
      rect("#d8793d", 6, row, 18, 1);
    }
    for (const col of [6, 23]) {
      rect(brass, col, 16, 3, 12);
      rect(gleam, col, 18, 1, 8);
      rect(ink, col + 1, 25, 1, 1);
    }
    for (const col of [5, 24]) {
      rect(ink, col, 26, 3, 4);
      rect(brass, col, 26, 3, 2);
      rect(gleam, col, 26, 2, 1);
    }
    rect(ink, 3, 14, 26, 5);
    rect(brass, 4, 16, 24, 2);
    rect(gleam, 5, 16, 22, 1);
    // The latch releases, then the lid pivots up, exposing its dark lining.
    const lid = 7 - lift;
    rect(ink, 3, lid + 3, 26, 7);
    rect(ink, 5, lid + 1, 22, 4);
    rect("#a0472c", 4, lid + 4, 24, 5);
    rect("#f19047", 6, lid + 2, 20, 2);
    for (const col of [6, 23]) {
      rect(brass, col, lid + 2, 3, 7);
      rect(gleam, col, lid + 2, 2, 5);
    }
    rect("#ffbf69", 9, lid + 2, 14, 1);
    rect("#763436", 9, lid + 6, 14, 1);
    rect("#ed9951", 9, lid + 7, 14, 1);
    rect("#fff5bd", 6, lid + 2, 2, 1);
    if (lift) {
      rect(brass, 4, lid + 8, 24, lift);
      rect(ink, 5, lid + 9, 22, Math.max(0, lift - 2));
      rect("#562b36", 6, lid + 10, 20, Math.max(0, lift - 5));
      rect(item ? gleam : "#371e29", 6, 14, 20, 2);
      if (item && flash > 0) {
        ctx.save();
        ctx.globalAlpha *= flash;
        for (let i = -2; i <= 2; i++) {
          ctx.fillStyle = i % 2 ? "#ffda7580" : "#fff4b1ba";
          ctx.beginPath();
          ctx.moveTo(13 + i * 3, 15);
          ctx.lineTo(16 + i * 11, 12 - (33 - Math.abs(i) * 7) * flash);
          ctx.lineTo(19 + i * 3, 15);
          ctx.fill();
        }
        ctx.restore();
      }
    }
    if (lift < 6) {
      const latch = t > 0 && t < 120 ? 11 : 13 - lift;
      rect(ink, 12, latch, 8, 8);
      rect(gleam, 13, latch + 1, 6, 6);
      rect("#14645d", 14, latch + 2, 4, 4);
      rect("#91fff0", 15, latch + 2, 2, 2);
    }
  }
  if (item && t >= 230) {
    const rise = Math.min(1, (t - 230) / 460);
    const iy = Math.round(11 - 35 * (1 - (1 - rise) ** 3) - 3 * Math.sin(rise * Math.PI));
    const halo = ctx.createRadialGradient(16, iy + 12, 1, 16, iy + 12, 19 + 8 * flash);
    halo.addColorStop(0, "#fff8ae");
    halo.addColorStop(0.42, "#ffc54f99");
    halo.addColorStop(1, "#ffb21300");
    ctx.fillStyle = halo;
    ctx.fillRect(-12, iy - 16, 56, 56);
    ctx.save();
    ctx.beginPath();
    ctx.rect(-12, -40, 56, 56);
    ctx.clip();
    ctx.translate(4, iy);
    // Snap the enlarged pixels to the world grid.
    paintReward(ctx, item, 24);
    ctx.restore();
    if (t < 1400) {
      for (let i = 0; i < 8; i++) {
        const p = (t - 260 - i * 66) / 610;
        if (p <= 0 || p >= 1) continue;
        const dx = Math.round(5 + (10 + i % 3 * 3) * p);
        star(16 + (i % 2 ? dx : -dx), Math.round(12 - (25 + i % 4 * 4) * p), Math.round(2 * Math.sin(p * Math.PI)));
      }
    }
  }
  ctx.restore();
}
