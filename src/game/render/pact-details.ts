// Archive 19be7d00, draw-world-woodlands.py and draw-world-settlements.py.
// Bake once at the paintings' native pixel size, below the live oak cut,
// actors, and dusk grading. Coordinates belong to the revision 5 maps.
type Brush = CanvasRenderingContext2D;
function dot(c: Brush, color: string, x: number, y: number, w = 1, h = 1) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}

const thread = "#ffe6a2";
const bronze = "#ac652a";
const ink = "#39201c";
const ribbons = [
  { x: 209, y: 95, dyes: ["#641f1a","#a3371a","#d85920","#ed8434","#ffa955"],
    stitch: ["....#....","....##...","...###.#.","..####.#.",".###.####","###..####","##....###",".##..###.","..#####.."] },
  { x: 253, y: 87, dyes: ["#103947","#115665","#137b86","#32a8a4","#81d9ca"],
    stitch: ["....#....","...###...","...###...","..#####..",".###.###.","###...###","##....###",".##..###.","..#####.."] },
  { x: 294, y: 80, dyes: ["#344019","#646e1b","#8b9728","#a9b837","#e1d65e"],
    stitch: [".......##","....#####","..#####.#",".####..##",".###..###","###..###.","##..###..",".#####...","#........"] },
];

function rod(c: Brush, x: number, y: number) {
  dot(c, ink, x - 12, y - 2, 25, 3);
  dot(c, "#da9e49", x - 11, y - 2, 23);
}

function pennant(c: Brush, { x, y, dyes, stitch }: typeof ribbons[number], showCloth: boolean) {
  // The cords start inside the opaque wood. The canopy masks the knots.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 31; i++) {
      const u = x + side * Math.round(i * 8 / 30);
      dot(c, ink, u, y - 31 + i, 2);
      dot(c, i % 3 ? "#cca36b" : "#9b683e", u, y - 31 + i);
    }
  }
  if (!showCloth) {
    // The moving medals replace the cloth only. Keep the supporting rod.
    rod(c, x, y);
    return;
  }
  for (let i = -9; i <= 9; i++) {
    const end = 28 + Math.floor(Math.abs(i) * .8);
    const fold = [1,2,3,3,2,2,1,1,2,3,4,3,3,2,2,1,0,1,2][i + 9]!;
    for (let j = 0; j <= end; j++) {
      const edge = Math.abs(i) === 9 || j === end;
      const hem = j === 3 || j === end - 3 || Math.abs(i) === 7;
      const tone = Math.max(0, fold - Number(j > 20) - Number(j < 3));
      const tint = edge ? ink : hem ? (fold > 1 ? "#edb956" : bronze) : dyes[tone]!;
      dot(c, tint, x + i - Number(j > 22) - Number(j > 29), y + j);
    }
  }
  rod(c, x, y);
  for (const dx of [-12,-8,7,11]) dot(c, thread, x + dx, y - 3, 2, 3);
  for (const offset of [1, 0]) stitch.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] === "#") {
      dot(c, offset ? dyes[0]! : thread, x - 4 + i, y + 10 + j + offset);
    }
  });
  for (const dy of [6, 22]) {
    dot(c, "#edb956", x - 1, y + dy, 3);
    dot(c, thread, x, y + dy - 1, 1, 3);
  }
}

function fern(c: Brush, x: number, y: number) {
  dot(c, "#18251488", x - 8, y - 1, 17, 3);
  for (const lean of [-9, 8, -5, 4, -1]) {
    for (let k = 0; k <= 8; k++) {
      const u = x + Math.round(lean * k / 8);
      const v = y - k - Math.round(Math.sin(k * .42) * 3) + Math.floor(Math.abs(lean) / 3);
      dot(c, "#273611", u, v, 2, 2);
      dot(c, k < 4 ? "#4f6916" : "#95a52a", u, v);
      if (k % 2) dot(c, k < 5 ? "#74881a" : "#bdc545", u - 1, v - 1, 3);
    }
  }
}

function fungi(c: Brush, x: number, y: number) {
  for (const [dx,dy,w] of [[0,0,4],[6,2,2],[-5,3,2]] as const) {
    if (dx && (x + dx) % 3 === 0) continue;
    dot(c, "#32211996", x + dx - w, y + dy, w * 2, 2);
    dot(c, "#e5bb82", x + dx, y + dy - w, 2, w);
    dot(c, "#592418", x + dx - w, y + dy - w - 1, w * 2 + 1, 2);
    dot(c, "#ca511e", x + dx - w, y + dy - w - 2, w * 2 + 1, 2);
    dot(c, "#ff9b3e", x + dx - w + 1, y + dy - w - 3, w * 2 - 1);
    dot(c, thread, x + dx - 1, y + dy - w - 3);
  }
}

function garden(c: Brush, x: number, y: number) {
  for (let i = 0; i < 46; i++) {
    const u = x + Math.round((18 + x % 9) * Math.cos(i * 2.4 + x) * Math.sqrt(i / 46));
    const v = y + Math.round(9 * Math.sin(i * 2.4 + x) * Math.sqrt(i / 46));
    dot(c, "#233010aa", u - 2, v, 6, 2);
    dot(c, "#455509", u, v - 4, 2, 5);
    dot(c, "#8d9b24", u - 2, v - 2, 3);
    dot(c, "#b3b433", u + 1, v - 3, 2);
    if (i % 3 === 0) continue;
    const petal = ["#ffe8a7","#e99b3c","#e3989a","#f9ce6c"][i % 4]!;
    dot(c, "#833f26", u - 1, v - 5, 3, 3);
    dot(c, petal, u - 2, v - 5, 4);
    dot(c, petal, u, v - 6, 1, 3);
    dot(c, "#ffefb4", u - 1, v - 6);
  }
}

// Flattened apron of individually jointed limestone around the well.
function apron(c: Brush) {
  const stone = ["#877561","#a8977c","#91806c","#b3a280"];
  for (let y = -25; y <= 25; y++) for (let x = -46; x <= 46; x++) {
    const grain = ((x + 47) * 67 + (y + 26) * 53 + x * y) % 23;
    const radius = Math.hypot(x / 46, y / 25) + (grain - 11) * .0014;
    if (radius > 1) continue;
    const joint = (Math.atan2(y / 25, x / 46) / Math.PI + 1) * 12;
    const rim = radius > .73;
    const seam = rim ? joint % 1 < .09 : (y + 30) % 6 === 0 || (x + 60 + Math.floor(y / 6) * 7) % 14 === 0;
    const bevel = radius > .94 || (radius > .69 && !rim);
    const color = seam || bevel ? "#493a30" : radius > .89 || (rim && joint % 1 < .17) ? "#d9bf90"
      : rim ? stone[Math.floor(joint) % 4]! : "#79634f";
    // Let the original paving and spill beside the bucket show through.
    if (y > 0 && radius > .92) {
      c.globalAlpha = .36;
      dot(c, "#372520", 464 + x, 351 + y);
    }
    c.globalAlpha = (rim ? .61 : .23) + grain / 100;
    dot(c, color, 464 + x, 349 + y);
  }
}

export function paintPactDetails(c: Brush, map: string, showPennants = true) {
  if (map !== "grove" && map !== "elderhall") return;
  c.save();
  if (map === "grove") {
    for (const ribbon of ribbons) pennant(c, ribbon, showPennants);
    for (const [x,y] of [[72,172],[92,307],[365,294],[456,194],[338,152],[378,155]] as const) fern(c,x,y);
    for (const [x,y] of [[78,176],[85,309],[377,299],[344,153]] as const) fungi(c,x,y);
  } else {
    apron(c);
    c.globalAlpha = 1;
    for (const [x,y] of [[253,248],[414,259],[597,342],[657,246],[182,517],[289,415]] as const) garden(c,x,y);
  }
  c.restore();
}
