import assert from "node:assert/strict";
import test from "node:test";
import { arrivalClearance, placeArrival, formatUiSafeTopPx, observeUiSafeTop, UI_SAFE_TOP_GAP_PX } from "./ui-geometry.ts";

test("the place name clears the walking sprite at the north edge without chasing it", () => {
  for (const [top, title, actor, room] of [[12, 69, 49, 704], [18, 84, 51, 382], [24, 176, 40, 560]]) {
    const shifts = new Set<number>();
    for (let head = 0; head <= top + title + 2 * actor; head += 0.25) {
      const feet = head + actor;
      const shift = arrivalClearance(head, feet, top, title, room);
      assert.ok(top + shift >= feet + 6 || top + shift + title <= head - 6);
      assert.ok(top + shift + title <= room);
      shifts.add(shift);
    }
    assert.equal(shifts.size, 2);
    assert.equal(arrivalClearance(room / 2, room / 2 + actor, top, title, room), 0);
  }
});

test("a large arrival clears moving feet even when the description needs its own row", () => {
  // 568 x 320, Wildwood. The drawing has 264 CSS pixels of space.
  const place = (head: number) => placeArrival(head, head + 37, 3, 151, 58, 91, 264);
  assert.deepEqual(place(110), { shift: 0, separate: 104 });
  assert.deepEqual(place(170), { shift: 0, separate: 0 });
  assert.deepEqual(place(62), { shift: 104, separate: 0 });
  assert.equal(place(65).separate, null);
  for (let head = 0; head <= 227; head += 0.25) {
    const { shift, separate } = place(head);
    const clear = (y: number, h: number) => {
      assert.ok(y >= 0 && y + h <= 264);
      assert.ok(y + h <= head - 5 || y >= head + 37 + 5);
    };
    clear(3 + shift, 58);
    if (separate !== null) clear(63 + shift + separate, 91);
  }
});

test("formatUiSafeTopPx adds configured gap", () => {
  assert.equal(formatUiSafeTopPx(40), `${40 + UI_SAFE_TOP_GAP_PX}`);
});

test("the safe top follows the HUD stack and clears when it closes", () => {
  const saved = globalThis.ResizeObserver;
  let resize: (() => void) | undefined;
  const observed = new Set<unknown>();
  let disconnected = false;
  let viewportTop = 10;
  let stackBottom = 100;
  let stackHeight = 90;
  let value = "";
  const viewport = {
    getBoundingClientRect: () => ({ top: viewportTop }),
    style: { setProperty: (_key: string, next: string) => { value = next; }, removeProperty: () => { value = ""; } },
  };
  const stack = { getBoundingClientRect: () => ({ bottom: stackBottom, height: stackHeight }) };
  class FakeResizeObserver {
    constructor(callback: () => void) { resize = callback; }
    observe(element: unknown) { observed.add(element); }
    disconnect() { disconnected = true; }
  }
  Object.assign(globalThis, { ResizeObserver: FakeResizeObserver });
  try {
    const cleanup = observeUiSafeTop(viewport as unknown as HTMLElement, stack as unknown as HTMLElement);
    assert.equal(value, "94");
    assert.deepEqual(observed, new Set([stack, viewport]));
    stackBottom = 140;
    stackHeight = 130;
    resize!();
    assert.equal(value, "134");
    viewportTop = 20;
    resize!();
    assert.equal(value, "124");
    stackHeight = 0;
    resize!();
    assert.equal(value, "");
    cleanup();
    assert.ok(disconnected);
  } finally {
    Object.assign(globalThis, { ResizeObserver: saved });
  }
});
