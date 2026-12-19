import assert from "node:assert/strict";
import test from "node:test";
import { arrivalClearance, hallStory, messageClearance, needsBriefNotice, placeArrival, pactGap, receiptOffset, formatUiSafeTopPx, observeUiSafeTop, UI_SAFE_TOP_GAP_PX } from "./ui-geometry.ts";

test("the Warden stays visible above his greeting at double text size", () => {
  const cael = { x: .46, y: .18, h: .14, w: .08 };
  const arrival = (head: number, planned = 34, after = 29) =>
    hallStory([cael], 0, 320, 320, after, head, head + 39, 60, planned);
  assert.equal(arrival(220), 130);
  assert.equal(arrival(201), 130);
  assert.equal(arrival(182), 254);
  assert.equal(arrival(220, 132), 132);
  assert.equal(arrival(220, 34, 137), 34);
  assert.equal(hallStory([], 0, 320, 320, 29, 222, 259, 60, 34), 34);
  // A narrow, letterboxed view uses the painted interior and canvas offset.
  assert.equal(hallStory([cael], 94, 330, 568, 98, 345, 386, 60, 105), 254);
});

test("the 320 × 384 portrait room leaves enough carpet for both lines and a walk", () => {
  const resident = { x: 144 / 320, y: 120 / 384, w: 32 / 320, h: 40 / 384 };
  const stops = new Set<number>();
  for (let y = 312; y >= 152; y -= .5) {
    const top = hallStory([resident], 0, 384, 384, 69, y, y + 40, 60, 71);
    assert.ok(top >= 166 && top + 60 <= 378);
    assert.ok(top + 66 <= y || top >= y + 46);
    stops.add(top);
  }
  assert.deepEqual([...stops], [192, 318]);
});

test("at desktop scale even the first line must clear Cael's head", () => {
  const cael = { x: .46, y: 24 / 288, h: 40 / 288, w: .08 };
  // A 59px heading and the 37px story share 100px of carpet.
  const arrival = (head: number) =>
    hallStory([cael], 0, 800, 800, 24, head, head + 112, 100, 24, 59);
  assert.equal(arrival(600), 233);
  assert.equal(arrival(340), 233);
  assert.equal(arrival(338), 694);
  for (let head = 174; head <= 625; head += .5) {
    const top = arrival(head);
    assert.ok(top >= 184 && top + 106 <= 800);
    assert.ok(top + 106 <= head || top >= head + 118);
  }
  // Move just the story if it alone covers Cael.
  assert.equal(hallStory([{ ...cael, y: .125 }], 0, 800, 800, 24, 600, 712, 100, 24, 59), 24);
});

test("the lantern receipt and story can use the clearing above the pact stones", () => {
  const trio = [{ x: .23, y: .79, w: .07, h: .1 }, { x: .49, y: .68, w: .07, h: .1 }];
  const middle = (after: number, size: number, planned: number) => pactGap(trio, 0, 320, 320, after, size, planned);
  assert.equal(middle(109, 50, 264), 135);
  assert.equal(middle(109, 60, 254), 130);
  assert.equal(middle(129, 60, 254), null);
  assert.equal(middle(109, 30, 294), null);
  assert.equal(pactGap([], 0, 320, 320, 109, 60, 254), null);
  // A letterboxed view can have an actor just above the middle.
  assert.equal(pactGap([{ ...trio[0]!, y: .57, h: .34 }], 18, 284, 320, 112, 50, 264), null);
});

test("use a free corner for the full receipt below the thumb controls", () => {
  const right = { x: .625, y: .86, w: .09, h: .136 };
  const left = { ...right, x: .18 };
  const at = (...people: typeof right[]) => receiptOffset(people, 237, 50, 294, 352, 265, 292, 276);
  assert.equal(at(), 0);
  assert.equal(at(right), -133);
  assert.equal(at(left), 117);
  assert.equal(at(left, right), 0);
  assert.equal(at({ ...left, y: .42 }), 0);
  assert.equal(at({ ...right, x: .94 }), 0);
});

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

test("a confirmation stays above the gate when the painted margin has room", () => {
  const top = 59, height = 31;
  for (const head of [26, 60, 300]) {
    const shift = messageClearance(head, head + 44, top, height, 638, 43.6);
    assert.ok(top + shift >= -43.6 + 5 && top + shift + height <= -5);
  }
  // A tight frame in Wildwood has no spare row above the scene.
  for (const margin of [0, 4, 42.9]) {
    assert.equal(top + messageClearance(29, 78, top, height, 717, margin) + height, 717 - 6);
    assert.equal(messageClearance(110, 159, top, height, 717, margin), 0);
  }
});

test("the gate roof stays clear when an enlarged notice has to sit on the painting", () => {
  // In these two north arrivals the initial top is already below the feet.
  for (const [head, feet, top, height, room, margin, gateBottom] of [
    [22, 58, 74, 96, 437, 7, 192], [22, 59, 74, 60, 264, 28, 194],
  ]) {
    const y = top + messageClearance(head, feet, top, height, room, margin);
    assert.ok(y >= gateBottom && y + height <= room - 6);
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
    assert.ok(shift !== null);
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
    getBoundingClientRect: () => ({ top: viewportTop, left: 100, right: 452 }),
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
    let left = 388;
    const lantern = {
      getBoundingClientRect: () => ({ left, right: left + 44, top: 26, height: 44, bottom: 70 }),
    };
    const stop = observeUiSafeTop(viewport as unknown as HTMLElement, stack as unknown as HTMLElement,
      lantern as unknown as HTMLElement);
    assert.equal(value, "54");
    assert.ok(observed.has(lantern));
    left = 452; // outside the painting in the right thumb rail
    resize!();
    assert.equal(value, "0");
    left = 448;
    resize!();
    assert.equal(value, "54");
    stop();

    let right = 100;
    const chip = {
      getBoundingClientRect: () => ({ left: 0, right, top: 22, height: 72, bottom: 94 }),
    };
    const untrack = observeUiSafeTop(viewport as unknown as HTMLElement, stack as unknown as HTMLElement,
      lantern as unknown as HTMLElement, chip as unknown as HTMLElement);
    left = 452;
    resize!();
    assert.equal(value, "0"); // the name and story can use both edges
    right = 104;
    resize!();
    assert.equal(value, "78"); // even a partial overlap must clear the whole preview
    left = 448;
    resize!();
    assert.equal(value, "78");
    right = 100;
    resize!();
    assert.equal(value, "54");
    assert.ok(observed.has(chip));
    untrack();
  } finally {
    Object.assign(globalThis, { ResizeObserver: saved });
  }
});

test("a tall tracked HUD leaves room for Rowan before a duplicate title", () => {
  // The second slot could once be capped inside the actor.
  const place = (head: number, top: number) => placeArrival(head, head + 37, top, 159, 66, 91, 264);
  assert.deepEqual(place(185, 185), { shift: null, separate: null });
  for (const top of [0, 76, 118, 153, 185, 200]) {
    for (let head = 0; head <= 227; head += 0.25) {
      const { shift, separate } = place(head, top);
      const clear = (start: number, height: number) => start >= top && start + height <= 264
        && (start + height <= head - 6 || start >= head + 37 + 6);
      if (shift === null) {
        assert.equal(separate, null);
        assert.ok(!clear(top, 66) && !clear(264 - 66 - 6, 66));
      } else {
        assert.ok(clear(top + shift, 66));
        if (separate !== null) assert.ok(clear(top + shift + 68 + separate, 91));
      }
    }
  }
});

test("frame the three pact stones with the arrival lines while both edges are clear", () => {
  for (const named of [false, true]) {
    const top = named ? 79 : 3;
    const place = (feet: number, clear = true) => placeArrival(
      feet - 37, feet, top, 120, 58, 60, 320, named, clear);
    for (const feet of [204, 233.33, 248]) {
      assert.deepEqual(place(feet), { shift: named ? null : 0, separate: 194 - top });
    }
    for (const feet of [248.25, 276, 320]) assert.deepEqual(place(feet), place(feet, false));
  }
});

test("frame the pact below a traveler on the north track without following every step", () => {
  for (const [room, title, traveler, text, first] of [
    [320, 33, 37, 61, 185], [407, 66, 37, 61, 212], [390, 30, 47, 19, 171],
  ]) {
    const top = 3, gap = 2, full = title + gap + text;
    const fixed = new Set<number>();
    for (let head = 0; head <= top + title + 6; head += .25) {
      const feet = head + traveler;
      const { shift, separate } = placeArrival(head, feet, top, full, title, text, room, false, true);
      assert.ok(shift !== null && separate !== null);
      const y = top + shift;
      assert.ok(y + title < first);
      assert.ok(y + title + 6 <= head || y >= feet + 6);
      assert.equal(y + full + separate, room - 6);
      fixed.add(y);
    }
    assert.equal(fixed.size, 2);
  }
});

test("give a spare row to the description if the HUD already includes the location", () => {
  for (const top of [78, 111, 131, 160, 185]) {
    for (let head = 0; head <= 227; head += 0.25) {
      const { shift, separate } = placeArrival(head, head + 37, top, 128, 66, 60, 264, true);
      const fits = (y: number, size: number) => y >= top && y + size <= 264
        && (y + size <= head - 6 || y >= head + 37 + 6);
      assert.equal(shift, null);
      if (separate !== null) assert.ok(fits(top + 68 + separate, 60));
      else assert.ok(!fits(top, 60) && !fits(264 - 60 - 6, 60));
    }
  }
});

test("paired Chronicle and update notices leave a lane for a moving actor on the short screen", () => {
  for (const top of [74, 93]) for (const full of [122, 158, 194, 270]) {
    for (let head = 0; head <= 283; ++head) {
      const feet = head + 37;
      const h = needsBriefNotice(full, 86, top, 320, 0, 37) ? 86 : full;
      const start = top + messageClearance(head, feet, top, h, 320, 0);
      assert.ok(start >= top && start + h <= 320);
      assert.ok(start >= feet + 6 || start + h <= head - 6);
    }
  }
  assert.equal(needsBriefNotice(86, 50, 74, 320, 0, 37), false);
  assert.equal(needsBriefNotice(194, 86, 74, 320, 206, 37), false);
  assert.equal(needsBriefNotice(194, 86, 74, 695, 0, 48), false);
  assert.equal(needsBriefNotice(194, 199, 74, 320, 0, 37), false);
});
