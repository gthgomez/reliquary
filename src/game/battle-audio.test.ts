import assert from "node:assert/strict";
import { test } from "node:test";
import { getActiveBattleVoiceCount, MAX_BATTLE_VOICES, playBattleActionCue, setMuted, stopBattleVoices, unlockAudio } from "./audio.ts";
import { makeBeast } from "./content.ts";
import { ReliquaryGame } from "./engine.ts";
import { TECHNIQUE_ANIMATION_PROFILES } from "./render/technique-animation-profiles.ts";
import type { ActionResult } from "./systems/battle-session.ts";
import type { Beast } from "./types.ts";

test("production battle markers synthesize bounded voices and release them on mute and skip", () => {
  let scheduled = 0;
  const connected = new Set<object>();
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
  const node = () => ({ connect() {}, disconnect() {} });
  class FakeAudioContext {
    state = "running";
    currentTime = 0;
    destination = node();
    createGain() { return { ...node(), gain: param() }; }
    createBiquadFilter() { return { ...node(), frequency: param() }; }
    createOscillator() {
      return {
        frequency: param(), detune: param(), connect() {}, stop() {},
        start() { scheduled++; connected.add(this); },
        disconnect() { connected.delete(this); },
      };
    }
  }
  const globals = globalThis as Record<string, unknown>;
  const previous = [globals.window, globals.document];
  globals.window = { AudioContext: FakeAudioContext };
  globals.document = { visibilityState: "visible", addEventListener() {} };
  try {
    unlockAudio();
    const game = new ReliquaryGame({ random: () => 0.42 });
    game.mode = "world";
    game.party = [makeBeast("briarling", 22, { random: () => 0.5 })];
    game.setBattleSpeed("normal");
    const live = game as unknown as {
      beginWild(foe: Beast): void; advanceBattlePresentation(ms: number): void;
      battlePresentation: { state(): { activeAction: ActionResult } };
    };
    live.beginWild(makeBeast("pebblet", 22, { random: () => 0.5 }));
    game.chooseBattleCommand("Strike");
    const action = live.battlePresentation.state().activeAction;
    for (let frame = 0; frame < 7; frame++) live.advanceBattlePresentation(50);
    assert.ok(getActiveBattleVoiceCount() > 0, "engine impacts must use tracked profile voices");
    const beforeSkip = scheduled;
    game.skipBattleMotion();
    assert.equal(scheduled, beforeSkip);
    assert.equal(getActiveBattleVoiceCount(), 0);
    game.setBattleSpeed("instant");
    game.chooseBattleCommand("Strike");
    assert.equal(scheduled, beforeSkip, "Instant battle emits no timed launch, impact or whiff");

    const beforeProfiles = connected.size;
    for (const profile of Object.values(TECHNIQUE_ANIMATION_PROFILES)) {
      for (const side of ["player", "foe"] as const) {
        const cue = { ...action, profileId: profile.id, actor: { ...action.actor!, side }, critical: true };
        const initial = scheduled;
        playBattleActionCue(cue, "impact");
        playBattleActionCue({ ...cue, result: "miss" }, "impact");
        assert.ok(scheduled > initial, profile.id);
        assert.ok(getActiveBattleVoiceCount() <= MAX_BATTLE_VOICES);
        assert.equal(connected.size - beforeProfiles, getActiveBattleVoiceCount());
      }
    }
    setMuted(true);
    assert.equal(getActiveBattleVoiceCount(), 0);
    const mutedCount = scheduled;
    playBattleActionCue(action, "impact");
    assert.equal(scheduled, mutedCount);
    setMuted(false);
    game.setBattleSpeed("normal");
    live.beginWild(makeBeast("pebblet", 22, { random: () => 0.5 }));
    game.chooseBattleCommand("Strike");
    for (let frame = 0; frame < 7; frame++) live.advanceBattlePresentation(50);
    assert.ok(getActiveBattleVoiceCount() > 0);
    game.destroy();
    assert.equal(getActiveBattleVoiceCount(), 0, "unmount stops and disconnects the battle cue immediately");
  } finally {
    setMuted(false);
    stopBattleVoices();
    for (const [index, name] of ["window", "document"].entries()) {
      if (previous[index] === undefined) delete globals[name];
      else globals[name] = previous[index];
    }
  }
});
