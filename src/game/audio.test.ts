import assert from "node:assert/strict";
import { setImmediate as settle } from "node:timers/promises";
import { test } from "node:test";
import { setMuted, startMusic, stopMusic, unlockAudio } from "./audio.ts";
import { fieldMusic, musicFor } from "./game-score.ts";
import { MAPS } from "./maps.ts";

test("every map has a field cue and combat overrides the location", () => {
  assert.deepEqual(Object.keys(fieldMusic).sort(), Object.keys(MAPS).sort());
  for (const [map, cue] of Object.entries({
    home: "elderhall", guild_in: "elderhall", grove: "grove", crownpool: "grove",
    wildwood: "road", briar_road: "road", ashenbarrow: "depths", reedcrypt_reservoir: "depths",
  })) assert.equal(musicFor(map), cue);
  assert.equal(musicFor("wildwood", "wild"), "wild");
  for (const battle of ["trial", "fixed", "warden"] as const) {
    assert.equal(musicFor("warden_hall", battle), "warden");
  }
});

test("one gesture-unlocked score follows the latest scene, mute, suspension and teardown", async (t) => {
  const globals = globalThis as Record<string, unknown>;
  const before = [globals.window, globals.document];
  const requests: string[] = [];
  const starts: [string, number][] = [];
  const stops: [string, number][] = [];
  const doc = {
    hidden: false,
    get visibilityState() { return this.hidden ? "hidden" : "visible"; },
    addEventListener(_: string, callback: () => void) { listeners.push(callback); },
  };
  const listeners: (() => void)[] = [];
  let now = 0;
  let state = "running";
  let notify = () => {};
  let release: () => void = () => {};
  let delay = false;
  const node = { connect() {}, disconnect() {} };
  class Context {
    get state() { return state; }
    get currentTime() { return now; }
    set onstatechange(callback: () => void) { notify = callback; }
    async resume() { state = "running"; notify(); }
    async suspend() { state = "suspended"; notify(); }
    destination = {};
    createGain() { return { ...node, gain: { value: 0, setValueAtTime() {}, setTargetAtTime() {} } }; }
    async decodeAudioData(data: ArrayBuffer) {
      const cue = new TextDecoder().decode(data);
      if (cue === "depths") throw new Error("Unsupported audio");
      if (delay) await new Promise<void>((resolve) => { release = resolve; });
      return { cue, duration: 60 };
    }
    createBufferSource() {
      return {
        ...node, buffer: { cue: "" }, loop: false,
        start(_: number, offset: number) { assert.ok(this.loop); starts.push([this.buffer.cue, offset]); },
        stop(at = now) { stops.push([this.buffer.cue, at]); },
      };
    }
  }
  t.mock.method(globalThis, "fetch", async (url: string) => {
    const cue = url.match(/^\/game\/music\/(\w+)\.mp3$/)?.[1];
    requests.push(cue ?? url);
    return new Response(cue);
  });
  globals.window = { AudioContext: Context };
  globals.document = doc;
  try {
    for (let i = 0; i < 100; i++) unlockAudio();
    assert.equal(listeners.length, 1);
    state = "suspended";
    for (let i = 0; i < 20; i++) startMusic("home");
    assert.equal(requests.length, 0, "suspended time must not accumulate notes");
    state = "running";
    notify();
    startMusic("inn_in");
    await settle();
    assert.deepEqual(starts, [["elderhall", 0]]);
    doc.hidden = true;
    listeners[0]();
    assert.equal(state, "suspended");
    doc.hidden = false;
    listeners[0]();
    assert.equal(state, "running");
    assert.equal(requests.length, 1, "visible again resumes the same loop");
    now = 68;
    delay = true;
    startMusic("grove");
    await settle();
    startMusic("briar_road");
    startMusic("briar_road", "wild");
    assert.deepEqual(requests, ["elderhall", "grove"], "only one decode in flight");
    delay = false;
    release();
    await settle();
    assert.deepEqual(starts, [["elderhall", 0], ["wild", 0]], "stale transitions must never play");
    assert.deepEqual(stops, [["elderhall", 68.6]], "fade the old score as combat starts");
    now = 70;
    startMusic("elderhall");
    await settle();
    assert.deepEqual(starts.at(-1), ["elderhall", 8], "return to the field's interrupted phrase");
    setMuted(true);
    startMusic("warden_hall", "trial");
    await settle();
    assert.equal(requests.length, 4, "muted sessions skip loading");
    setMuted(false);
    await settle();
    assert.deepEqual(starts.at(-1), ["warden", 0]);
    startMusic("ashenbarrow");
    await settle();
    assert.deepEqual(stops.at(-1), ["warden", 70.6], "bad files must not trap the player in battle music");
    delay = true;
    startMusic("grove");
    await settle();
    stopMusic();
    release();
    await settle();
    assert.equal(starts.length, 4, "unmount cancels pending playback");
  } finally {
    stopMusic();
    setMuted(false);
    for (const [index, name] of ["window", "document"].entries()) {
      if (before[index] === undefined) delete globals[name];
      else globals[name] = before[index];
    }
  }
});
