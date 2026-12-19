/**
 * A complete two-step cycle. Source art supplies the face, jacket and their
 * details. Poses use integer coordinates on the 27 × 40 source grid. Draw
 * into an empty cell once per direction and phase, then cache it.
 */
const rows: Record<string, number> = { down: 0, left: 40, right: 80, up: 120 };

// Boot toe X and sole lift for the far and near leg, seen facing left.
// The trailing heel rises before the knee passes under the belt.
const sideSteps = [
  [5, 1, 11, 0], [4, 1, 13, 0], [3, 0, 15, 0], [6, 0, 14, 2],
  [12, 0, 7, 1], [13, 0, 5, 1], [15, 0, 3, 0], [12, 2, 7, 0],
] as const;

const ink = "#180f19";

function boot(ctx: CanvasRenderingContext2D, toe: number, lift: number, near: boolean): void {
  const hip = near ? 15 : 11;
  const ankle = toe + 4;
  const knee = Math.floor((hip + ankle) / 2) - lift;
  const sole = 39 - lift;
  const span = (color: string, x: number, y: number, w: number, h = 1) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  // Bent knee and cuff. Connect the leg at the hip even during toe-off.
  for (let y = 29; y < sole - 2; y++) {
    const x = y <= 32 ? Math.round(hip + (knee - hip) * (y - 29) / 3)
      : Math.round(knee + (ankle - knee) * (y - 32) / (sole - 34));
    span(ink, x - 3, y, 7);
    span(near ? "#513a37" : "#34252e", x - 2, y, 4);
    if (y === sole - 5) span(near ? "#bd5927" : "#843e24", x - 2, y, 4);
    if (y === sole - 4) span(near ? "#eb883e" : "#b25a32", x - 2, y, 3);
  }
  span(ink, toe + 2, sole - 3, 5);
  span(ink, toe, sole - 2, 7, 3);
  span(near ? "#873d25" : "#50271e", toe + 2, sole - 3, 4, 3);
  span(near ? "#b9572d" : "#74371f", toe + 1, sole - 2, 3, 2);
  span(near ? "#ff9a52" : "#c56630", toe + 1, sole - 2, 2);
}

function profile(ctx: CanvasRenderingContext2D, sheet: CanvasImageSource, phase: number): void {
  const [far, farLift, near, nearLift] = sideSteps[phase];
  const drop = phase === 2 || phase === 6 ? 1 : 0;
  const swing = [0, -2, -3, -2, 0, 2, 4, 2][phase];
  const trail = [0, 0, 1, 2, 1, 0, 1, 2][phase];
  boot(ctx, far, farLift, false);
  boot(ctx, near, nearLift, true);

  // Far glove crosses in front of the belt as its opposite foot lands.
  if (swing > 0) {
    ctx.fillStyle = ink;
    ctx.fillRect(9 - swing, 25, 6, 5);
    ctx.fillStyle = "#a45028";
    ctx.fillRect(10 - swing, 26, 4, 3);
    ctx.fillStyle = "#efb466";
    ctx.fillRect(10 - swing, 26, 2, 2);
  }
  // The cape hem follows a beat after the shoulder. Retain the gold edge.
  ctx.drawImage(sheet, 15, 62, 6, 8, 15 + trail, 22 + drop - trail, 6, 8);
  ctx.drawImage(sheet, 0, 40, 27, 22, 0, drop, 27, 22);
  ctx.drawImage(sheet, 0, 62, 17, 8, 0, 22 + drop, 17, 8);
  // Jacket panel beneath the swinging arm.
  ctx.fillStyle = "#34191c";
  ctx.fillRect(10, 22 + drop, 6, 7);
  ctx.fillStyle = "#78391f";
  ctx.fillRect(11, 23 + drop, 4, 4);
  ctx.fillStyle = "#ae5b2c";
  ctx.fillRect(10, 27 + drop, 5, 1);
  // Independent cuff and sleeve placements keep the elbow near the ribs.
  const elbow = Math.round(swing / 2);
  const lift = Math.abs(swing) >= 3 ? 1 : 0;
  ctx.drawImage(sheet, 10, 62, 6, 5, 10 + elbow, 22 + drop, 6, 5);
  ctx.drawImage(sheet, 10, 66, 6, 4, 10 + swing, 26 + drop - lift, 6, 4);
}

export function drawRowanStride(
  ctx: CanvasRenderingContext2D, sheet: CanvasImageSource, direction: string, phase: number,
): void {
  const row = rows[direction];
  if (!Number.isInteger(row) || !Number.isInteger(phase) || phase < 0 || phase > 7) {
    throw new RangeError("Invalid Rowan stride");
  }
  if (phase === 0) {
    ctx.drawImage(sheet, 0, row, 27, 40, 0, 0, 27, 40);
    return;
  }
  ctx.save();
  if (direction === "right" || direction === "left") {
    if (direction === "right") {
      ctx.translate(27, 0);
      ctx.scale(-1, 1);
    }
    profile(ctx, sheet, phase);
  } else {
    const up = direction === "up";
    const drop = phase === 2 || phase === 6 ? 1 : 0;
    const swing = [0, 1, 2, 1, 0, -1, -2, -1][phase] * (up ? -1 : 1);
    // Keep the leading foot grounded. Tuck the other boot under the hem.
    const leftLift = Math.max(0, swing);
    const rightLift = Math.max(0, -swing);
    // The cuffs trail the lifting foot by a fraction of a stride.
    const leftCuff = phase === 3 ? 0 : -swing;
    const rightCuff = phase === 7 ? 0 : phase === 4 ? 1 : swing;
    ctx.drawImage(sheet, 0, row + 30, 13, 10, 0, 30 - leftLift, 13, 10);
    ctx.drawImage(sheet, 13, row + 30, 14, 10, 13, 30 - rightLift, 14, 10);
    const arm = up ? 6 : 9;
    ctx.drawImage(sheet, 0, row + 21, 27, 2, 0, 21 + drop, 27, 2);
    ctx.drawImage(sheet, 0, row + 21, arm, 10, 0, 21 + drop + leftCuff, arm, 10);
    ctx.drawImage(sheet, 27 - arm, row + 21, arm, 10, 27 - arm, 21 + drop + rightCuff, arm, 10);
    ctx.drawImage(sheet, arm, row + 21, 27 - 2 * arm, 10, arm, 21 + drop, 27 - 2 * arm, 10);
    ctx.drawImage(sheet, 0, row, 27, 21, 0, drop, 27, 21);
  }
  ctx.restore();
}
