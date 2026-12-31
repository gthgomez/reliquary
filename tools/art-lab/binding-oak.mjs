/**
 * Assemble the Elderhall oak and west road from game art and the 96px AGES
 * wayfinder bake. This offline tool is not used by the game or by CI.
 *
 * From an AGES checkout with Blender 4.3.2 and Pillow available, run
 *   python -m ages_blender.studio_bake --out /tmp/wayfinder --size 96
 * From Reliquary with Node, pngjs and ImageMagick 6 installed, run
 *   node tools/art-lab/binding-oak.mjs /tmp/wayfinder /tmp/binding-oak.webp
 *   cmp /tmp/binding-oak.webp public/game/waymarks/binding-oak.webp
 * Inspect differences before replacing the atlas. Other renderers and WebP
 * encoders can change individual pixels or the file encoding.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PNG } from "pngjs";
import { drawings } from "../../src/game/render/scene-art.generated.ts";

const [directory, output] = process.argv.slice(2);
if (!directory || !output) throw Error("Supply a wayfinder bake directory and a new WebP path");
const load = (name) => PNG.sync.read(readFileSync(join(directory, name + ".png")));
const day = load("day"),
  dusk = load("dusk");
const registration = JSON.parse(readFileSync(join(directory, "registration.json"), "utf8"));
const [x, y, width, height] = drawings.elderhall.layers.find((layer) => layer.object === "green_tree").source;
if (
  width !== 114 ||
  height !== 112 ||
  ![day, dusk].every((frame) => frame.width === 96 && frame.height === 96) ||
  registration.size !== 96 ||
  Math.round((registration.anchor[1] * 2) / 3) !== 59 ||
  Math.round((registration.light[0] * 2) / 3) !== 19 ||
  Math.round((registration.light[1] * 2) / 3) !== 46
)
  throw Error("Recheck the crop and light markers against binding-oak.ts before packing");
const oak = PNG.sync.read(
  execFileSync("convert", [
    "public/game/art/elderhall-layers.webp",
    "-crop",
    width + "x" + height + "+" + x + "+" + y,
    "+repage",
    "PNG32:-",
  ]),
);
const atlas = new PNG({ width: 576, height: 264 });
let X = 0,
  Y = 0;
let seed = 5;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const rgb = (n) => [n >> 16, (n >> 8) & 255, n & 255];
function pixel(x, y, color, a = 1) {
  x = Math.round(x) + X;
  y = Math.round(y) + Y;
  const b = atlas.data,
    i = (x + y * atlas.width) * 4,
    old = b[i + 3] / 255;
  if (a === 0) return;
  const c = typeof color === "number" ? rgb(color) : color;
  const alpha = a + old * (1 - a);
  for (let j = 0; j < 3; j++) b[i + j] = Math.round((c[j] * a + old * (1 - a) * b[i + j]) / alpha);
  b[i + 3] = Math.round(alpha * 255);
}
function rect(x, y, w, h, c, a = 1) {
  for (let u = 0; u < w; u++) for (let v = 0; v < h; v++) pixel(x + u, y + v, c, a);
}
function diamond(x, y, w, h, c) {
  for (let i = -h; i <= h; i++) {
    let r = Math.floor(w * (1 - Math.abs(i) / h));
    rect(x - r, y + i, r * 2 + 1, 1, c);
  }
}
function glow(x, y, r, c, power = 0.8) {
  for (let u = -r; u <= r; u++)
    for (let v = -r; v <= r; v++) {
      let l = Math.hypot(u, v) / r;
      if (l < 1) pixel(x + u, y + v, c, power * (1 - l) ** 2);
    }
}
function stamp(p, x, y, sx = 0, sy = 0, w = p.width, h = p.height) {
  for (let i = 0; i < w; i++)
    for (let j = 0; j < h; j++) {
      const n = (i + sx + (j + sy) * p.width) * 4;
      pixel(x + i, y + j, p.data.slice(n, n + 3), p.data[n + 3] / 255);
    }
}
// Lift the stitch patterns directly from the painted pennants in the Grove.
const pennants = readFileSync("src/game/render/pact-details.ts", "utf8");
const stitches = [...pennants.matchAll(/stitch: (\[[^\]]+\])/g)].map((m) => JSON.parse(m[1]));
if (stitches.length !== 3) throw Error("missing Grove pennant");
const letters = {
  B: [30, 17, 17, 30, 17, 17, 30],
  I: [14, 4, 4, 4, 4, 4, 14],
  N: [17, 25, 25, 21, 19, 19, 17],
  D: [30, 17, 17, 17, 17, 17, 30],
  G: [14, 17, 16, 23, 17, 17, 14],
  R: [30, 17, 17, 30, 20, 18, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  E: [31, 16, 16, 30, 16, 16, 31],
  " ": [],
};
function letter(x, y, s, c, opacity = 1) {
  for (const k of s) {
    letters[k].forEach((row, j) => {
      for (let i = 0; i < 5; i++) if (row & (16 >> i)) pixel(x + i, y + j, c, opacity);
    });
    x += k === " " ? 5 : 6;
  }
}
const deep = 0x251822,
  gold = 0xc67d31,
  light = 0xffdb7c,
  ivory = 0xfff3be;
const palettes = [
  [0x251d30, 0x582744, 0x933452, 0xc95170, 0xe98a92, 0xffceae, 0xfff1d7],
  [0x321c2c, 0x6c242d, 0xaf3329, 0xef6030, 0xff9d33, 0xffdb65, 0xffffd0],
  [0x152637, 0x193c52, 0x275a75, 0x3498a4, 0x53d4cb, 0x98f6ee, 0xebffef],
  [0x222637, 0x204543, 0x3b6932, 0x73a32f, 0xc4da35, 0xf5fe8f, 0xfffee4],
];
for (let phase = 0; phase < 4; phase++) {
  X = phase * 144;
  seed = 539;
  const pal = palettes[phase];
  // Keep the post aligned and stretch the grain of the wooden board between the two castings.
  stamp(day, 54, 0, 30, 0, 45, 25);
  stamp(day, 62, 45, 38, 48, 40, 45);
  stamp(day, 5, 18, 0, 21, 29, 34);
  stamp(day, 116, 24, 62, 27, 23, 24);
  for (let i = 34; i < 116; i++) {
    stamp(day, i, 24, 32 + Math.floor(rand() * 26), 27, 1, 21);
    for (let j = 29; j <= 40; j++) pixel(i, j, rand() < 0.55 ? 0x153337 : 0x173940);
  }
  // Refine the inlay and brighten the left-facing bevel.
  rect(34, 30, 82, 1, 0x122c32);
  rect(34, 38, 82, 1, 0x0d2328);
  letter(37, 32, "BINDING GROVE", 0x050f12);
  for (const [x, y] of [
    [37, 30],
    [36, 31],
    [38, 31],
    [37, 32],
  ])
    letter(x, y, "BINDING GROVE", 0xffe5aa, 0.13);
  letter(37, 31, "BINDING GROVE", 0xffffdf);
  for (let i = 0; i < 10; i++) {
    const h = Math.round(i * 0.68);
    rect(20 + i, 35 - h, 1, h * 2 + 1, 0xffebb0);
  }
  rect(26, 34, 8, 3, 0xfff5c3);
  seed = 539;
  // Preserve shading, stepped silhouette and bark of the original oak.
  for (let x = 0; x < 114; x++)
    for (let y = 0; y < 112; y++) {
      let i = 4 * (x + y * 114),
        [r, g, b, a] = oak.data.slice(i, i + 4);
      if (!a) continue;
      if (
        (g >= r * 0.93 || (g > 105 && r < g * 1.13)) &&
        g > b * 0.88 &&
        (y < 60 || ((x < 32 || x > 79) && y < 81))
      ) {
        const q = Math.max(0, Math.min(5.99, (g - 19) / 34)),
          k = Math.floor(q),
          u = rgb(pal[k]),
          v = rgb(pal[k + 1]);
        [r, g, b] = u.map((n, j) => n + (v[j] - n) * (q - k));
      }
      pixel(17 + x, 56 + y, [r, g, b], a / 255);
    }
  // Break the canopy silhouette with tassels of blossom.
  for (const [x, y, n] of [
    [24, 104, 16],
    [32, 95, 14],
    [38, 83, 9],
    [53, 76, 7],
    [63, 82, 8],
    [99, 90, 12],
    [118, 97, 15],
    [126, 109, 18],
    [91, 84, 12],
    [81, 66, 8],
    [61, 65, 6],
  ]) {
    for (let j = 0; j < 5; j++) {
      const h = Math.floor(n * (0.4 + rand() * 0.7)),
        u = x + j * 3 - 6,
        v = y + rand() * 4 - 3;
      for (let t = h; t >= 0; t--) {
        const w = t / h < 0.77 ? 2 : 1;
        const d = Math.floor(2 + rand() * 2);
        rect(u + rand(), v + t, w, 1, pal[d]);
        if (t % 2 === 0) pixel(u - 1, v + t, pal[d + 1]);
      }
    }
  }
  for (let j = 0; j < 390; j++) {
    const x = Math.floor(rand() * 114),
      y = Math.floor(rand() * 62);
    const [r, g, , a] = oak.data.slice((x + 114 * y) * 4, (x + 114 * y + 1) * 4);
    if (a < 100 || g < r * 0.94 || g < 54) continue;
    const c = Math.min(6, Math.floor(2 + g / 42 + rand()));
    rect(x + 17, y + 56, 1 + Math.round(rand()), 1, pal[c]);
    if (rand() < 0.4) pixel(x + 17, y + 57, pal[Math.max(0, c - 2)]);
  }
  function chain(x, y, end) {
    for (let i = y; i < end; i++) {
      rect(x - 1, i, 3, 1, deep, 0.85);
      pixel(x, i, i % 3 === 0 ? light : gold);
    }
  }
  // A braided cable between the branches.
  for (let i = 0; i <= 84; i++) {
    const x = 30 + i,
      y = 96 + Math.sin((Math.PI * i) / 84) * 12;
    rect(x, y, 1, 3, deep);
    pixel(x, y + 1, i % 3 ? gold : light);
    if (i % 7 === 0) {
      diamond(x, y + 4, 2, 3, deep);
      diamond(x, y + 4, 1, 2, light);
    }
  }
  for (const [x, y, t] of [
    [31, 98, 124],
    [46, 102, 119],
    [100, 103, 123],
    [115, 94, 116],
  ]) {
    chain(x, y, t);
    diamond(x, t, 5, 8, deep);
    diamond(x, t, 4, 7, gold);
    diamond(x, t, 3, 5, phase ? pal[5] : 0x813d33);
    diamond(x, t, 2, 3, phase ? 0xfffee1 : 0xe78b38);
    pixel(x - 1, t - 1, ivory);
    rect(x - 4, t - 5, 9, 1, deep);
    rect(x - 3, t - 6, 7, 1, light);
    rect(x, t + 8, 1, 4, gold);
    pixel(x, t + 11, light);
    if (phase) glow(x, t, 13, pal[5], 0.45);
  }
  // Inlaid keepsake, a single brass ring set with the Grove's embroidery.
  const cx = 73,
    cy = 106,
    rad = phase ? 19 : 15;
  chain(cx, 71, cy - rad);
  const enamel = [0x133238, 0x841f17, 0x103c57, 0x25431a][phase];
  for (let i = -rad - 1; i <= rad + 1; i++)
    for (let j = -rad - 1; j <= rad + 1; j++) {
      const d = Math.hypot(i, j);
      if (d < rad + 1) pixel(cx + i, cy + j, deep);
      if (d < rad - 0.5 && d > rad - 3.5)
        pixel(cx + i, cy + j, d < rad - 1.4 ? (i + j < 0 ? light : gold) : 0x7c3923);
      if (d < rad - 1.6 && d > rad - 2.5 && i + j < -8) pixel(cx + i, cy + j, ivory);
      if (d < rad - 4) {
        pixel(cx + i, cy + j, enamel);
        if (i + j < -6) pixel(cx + i, cy + j, 0xffebb0, 0.08);
        if (i + j > 9) pixel(cx + i, cy + j, deep, 0.25);
        if (d >= rad - 5) pixel(cx + i, cy + j, light, 0.67);
      }
    }
  for (let i = 0; i < 4; i++) {
    const x = cx + Math.round(Math.sin((i * Math.PI) / 2) * (rad - 1)),
      y = cy + Math.round(Math.cos((i * Math.PI) / 2) * (rad - 1));
    diamond(x, y, 4, 6, deep);
    diamond(x, y, 3, 5, gold);
    diamond(x, y, 2, 3, light);
    pixel(x, y, ivory);
  }
  if (phase) {
    const motif = stitches[phase - 1];
    for (const offset of [2, 1, 0])
      motif.forEach((row, j) => {
        for (let i = 0; i < row.length; i++)
          if (row[i] === "#") {
            rect(
              cx - 9 + i * 2,
              cy - 9 + j * 2 + offset,
              2,
              2,
              offset === 2 ? deep : offset === 1 ? pal[4] : 0xffface,
            );
          }
      });
    for (const [x, y] of [
      [44, 75],
      [53, 90],
      [100, 85],
      [106, 110],
      [52, 132],
      [84, 70],
      [92, 131],
      [22, 93],
    ]) {
      glow(x, y, 8, pal[5], 0.8);
      rect(x - 2, y, 5, 1, ivory);
      rect(x, y - 3, 1, 7, ivory);
    }
  } else {
    diamond(cx, cy, 6, 9, deep);
    diamond(cx, cy, 5, 8, gold);
    diamond(cx, cy, 4, 7, light);
    diamond(cx, cy + 1, 3, 5, 0x1b5752);
    diamond(cx - 1, cy - 1, 1, 3, 0x78b28c);
  }
  for (let i = 0; i < 70; i++) {
    let a = rand() * Math.PI * 2,
      r = 0.35 + rand() * 0.68;
    let x = 72 + Math.cos(a) * 55 * r,
      y = 154 + Math.sin(a) * 11 * r;
    rect(x, y, 1 + Math.round(rand()), 1, pal[3 + (i % 3)]);
  }
}
X = 0;
Y = 168;
stamp(day, 0, 0);
stamp(dusk, 96, 0);
X = 192;
// The path keeps its stone surface. Cast bronze leaves are set into it.
for (let i = 0; i < 490; i++) {
  const x = rand() * 332,
    y = 30 + Math.sin(x / 37) * 6 + Math.max(0, x - 216) * 0.17 + (rand() + rand() - 1) * 26;
  let c = [0x8e423e, 0xe67776, 0xffceb0, 0xffb577][i % 4];
  rect(x, y + 1, 2, 1, 0x582c1a, 0.4);
  rect(x, y, 2, 1, c, 0.84);
  if (i % 3 === 0) pixel(x + 2, y - 1, 0xffdfb1);
}
for (let x of [24, 106, 199, 338]) {
  const y = Math.round(30 + Math.sin(x / 37) * 6 + Math.max(0, x - 216) * 0.17);
  for (let i = -12; i < 11; i++) {
    const h = Math.round(6 * Math.sin(((i + 12) / 22) * Math.PI));
    rect(x + i, y - h + 2, 1, h * 2 + 1, 0x503020, 0.46);
    rect(x + i, y - h, 1, h * 2 + 1, i < 1 ? 0xddab63 : 0xad7340, 0.78);
    if (h > 1) rect(x + i, y - h + 1, 1, h * 2 - 1, 0x27413f, 0.74);
  }
  for (let i = 0; i < 7; i++) {
    rect(x - 9 + i, y - Math.round(i * 0.53), 3, 1, light, 0.78);
    rect(x - 9 + i, y + Math.round(i * 0.53), 3, 1, light, 0.78);
  }
  rect(x - 7, y, 14, 1, ivory, 0.83);
  diamond(x + 5, y, 1, 1, light);
}

const webp = execFileSync("convert", ["png:-", "-define", "webp:lossless=true", "webp:-"], {
  input: PNG.sync.write(atlas),
});
writeFileSync(output, webp, { flag: "wx" });
