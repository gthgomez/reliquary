import assert from "node:assert/strict";
import { test } from "node:test";
import { oldRoadLoop, SCORE_RATE } from "./old-road-score.ts";
import { setMuted, startMusic, startTitleMusic, stopMusic, stopTitleMusic } from "./audio.ts";

test("Old Road variations have distinct pitches, bounded samples, and a quiet loop seam", () => {
  const themes = (["day", "sunset", "night"] as const).map(oldRoadLoop);
  for (const samples of themes) {
    assert.ok(samples.length >= SCORE_RATE * 18 && samples.byteLength < 1_500_000);
    let peak = 0;
    for (const value of samples) peak = Math.max(peak, Math.abs(value));
    assert.ok(peak > 0.1 && peak < 0.5);
    assert.ok(Math.abs(samples[0] - samples[samples.length - 1]) < 0.005);
  }
  assert.deepEqual(themes[1], oldRoadLoop("sunset"), "private noise stream");
  assert.notDeepEqual(themes[0].slice(0, 1000), themes[2].slice(0, 1000));
  assert.ok(themes[0].length < themes[1].length && themes[1].length < themes[2].length);
});

test("title music shares the game context, suspends when hidden, and yields to gameplay", async () => {
  const globals = globalThis as Record<string, unknown>;
  const previous = [globals.window, globals.document];
  let contexts = 0, starts = 0, stops = 0, disconnects = 0;
  let visibilityChanged = () => {};
  let state = "running";
  let blockResume = false;
  const doc = {
    get hidden() { return this.visibilityState === "hidden"; },
    visibilityState: "visible",
    addEventListener(event: string, fn: () => void) {
      assert.equal(event, "visibilitychange");
      visibilityChanged = fn;
    },
  };
  class Audio {
    constructor() { contexts++; }
    get state() { return state; }
    async suspend() { state = "suspended"; }
    async resume() {
      if (blockResume) throw new Error("Denied");
      state = "running";
    }
    createGain() { return { gain: { setTargetAtTime() {} }, connect() {} }; }
    createBuffer(channels: number, frames: number, rate: number) {
      assert.equal(channels, 1);
      assert.equal(rate, SCORE_RATE);
      return { getChannelData: () => new Float32Array(frames) };
    }
    createBufferSource() {
      return {
        connect() {},
        start() { starts++; },
        stop() { stops++; },
        disconnect() { disconnects++; },
      };
    }
  }
  globals.document = doc;
  globals.window = { AudioContext: Audio, setTimeout: () => 1000000 };
  try {
    setMuted(true);
    assert.equal(startTitleMusic("sunset"), false);
    assert.equal(contexts, 0);
    setMuted(false);
    assert.equal(startTitleMusic("sunset"), true);
    assert.equal(startTitleMusic("night"), true);
    assert.equal(starts - stops, 1);
    doc.visibilityState = "hidden";
    visibilityChanged();
    assert.equal(state, "suspended");
    assert.equal(startTitleMusic("day"), false);
    doc.visibilityState = "visible";
    visibilityChanged();
    assert.equal(state, "running");
    assert.equal(starts, 2, "visibility restores the same loop");
    setMuted(true);
    assert.equal(stops, starts);
    setMuted(false);
    state = "suspended";
    blockResume = true;
    let denied = false;
    startTitleMusic("day", () => { denied = true; });
    await Promise.resolve();
    assert.ok(denied);
    assert.equal(stops, starts);
    blockResume = false;
    assert.equal(startTitleMusic("day"), true);
    state = "suspended";
    startMusic();
    assert.equal(startTitleMusic("sunset"), false);
    assert.equal(stops, starts);
    stopMusic();
    stopTitleMusic();
    assert.equal(stops, disconnects);
    assert.equal(contexts, 1);
  } finally {
    stopMusic();
    setMuted(false);
    for (const [index, name] of ["window", "document"].entries()) {
      if (previous[index] === undefined) delete globals[name];
      else globals[name] = previous[index];
    }
  }
});
