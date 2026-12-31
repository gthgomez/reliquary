// Generated with Blender by tools/art-lab/cine-rig.py.
// Normalized foot center, floor position and projected height.
export const SHOTS = {
  idle: {
    player: { x: 0.2350, y: 0.9450, h: 0.6000 },
    foe: { x: 0.6800, y: 0.5290, h: 0.2400 },
    cael: { x: 0.5038, y: 0.1561, h: 0.1877 },
  },
  side: {
    player: { x: 0.2100, y: 0.8100, h: 0.4900 },
    foe: { x: 0.7900, y: 0.8100, h: 0.3900 },
    cael: { x: 0.8289, y: 0.4528, h: 0.4281 },
  },
  allyClose: {
    player: { x: 0.3400, y: 0.8800, h: 0.6800 },
    foe: { x: 1.1449, y: 0.8800, h: 0.5412 },
    cael: { x: 0.9629, y: 0.4623, h: 0.5356 },
  },
  foeClose: {
    player: { x: -0.3466, y: 0.8800, h: 0.8167 },
    foe: { x: 0.6200, y: 0.8800, h: 0.6499 },
    cael: { x: 0.8600, y: 0.3737, h: 0.5553 },
  },
  trial: {
    player: { x: 0.2480, y: 0.9100, h: 0.5700 },
    foe: { x: 0.6800, y: 0.6400, h: 0.2430 },
    cael: { x: 0.5000, y: 0.3596, h: 0.2050 },
  },
} as const;

// [travel fraction, height above ground in body lengths]
export const STEP = [
  [0.00000, 0.00000],
  [0.04545, 0.00000],
  [0.13636, 0.02555],
  [0.22727, 0.04542],
  [0.31818, 0.05961],
  [0.40909, 0.06813],
  [0.50000, 0.07096],
  [0.59091, 0.06813],
  [0.68182, 0.05961],
  [0.77273, 0.04542],
  [0.86364, 0.02555],
  [0.95455, 0.00000],
  [1.00000, 0.00000],
] as const;
