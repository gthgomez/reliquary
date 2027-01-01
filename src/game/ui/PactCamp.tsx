import { useState, type KeyboardEvent } from "react";
import type { ReliquaryGame } from "../engine";
import { SPECIES } from "../content";
import type { Snapshot } from "../types";
import { isNight, worldClockLabel } from "../world/world-time.ts";
import {
  acornGame, campActions, campObservation, chooseWalker, natureOf, shareCamp, sharedMemories, walkingPartner,
} from "../world/pact-companion.ts";
import { CreaturePicture } from "./components/Illustration.tsx";
import { OverlayPanel } from "./OverlayPanel.tsx";
import { SaveRecoveryStatus } from "./AppStatus.tsx";
import "./pact-camp.css";

type Props = { game: ReliquaryGame; snap: Snapshot };

function LanternFire() {
  return <svg viewBox="0 0 24 26" width="24" height="26" fill="none" aria-hidden="true">
    <path d="M4 23l16-4M4 19l16 4" stroke="#be895a" strokeWidth="2.5" strokeLinecap="round" />
    <path fill="#df6539" d="M12 1c1 6-5 8-5 12-1-1-2-3-2-5-5 13 16 15 14 3l-2-5-1 5z"/>
    <path fill="#ffcf72" d="M11 8c0 5-5 5-2 9 2 3 8 1 7-4l-2 2z"/>
    <path fill="#ffecc5" d="M12 13c-1 2-3 4 0 5 2 0 2-2 0-5Z"/>
  </svg>;
}

export function PactCampButton({ game, snap }: Props) {
  const partner = walkingPartner(snap.party, snap.flags);
  return (
    <button type="button" className="pact-camp-entry" aria-label="Camp"
      onKeyDown={e => {
        if (e.code !== "KeyZ") return;
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) e.currentTarget.click();
      }}
      onClick={() => {
        if (game.menu !== "root" || !game.party.length || game.mode !== "world") return;
        game.menu = "pactCamp";
        game.menuIndex = 0;
        game.emitPublic();
      }}
    >
      <LanternFire />
      <strong>Camp</strong>
      <span>{partner ? "Walking with " + partner.nickname : "Choose a walking companion"}</span>
    </button>
  );
}

function campKeys(event: KeyboardEvent<HTMLDivElement>) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  // Let native details disclosure keys through without invoking field confirm.
  if (target.tagName === "SUMMARY" && (event.code === "Enter" || event.code === "Space")) {
    event.stopPropagation();
    return;
  }
  if (event.code === "KeyZ" && (target instanceof HTMLButtonElement || target.tagName === "SUMMARY")) {
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) target.click();
    return;
  }
  const offset = ["ArrowRight", "ArrowDown", "KeyS"].includes(event.code) ? 1
    : ["ArrowLeft", "ArrowUp", "KeyW"].includes(event.code) ? -1 : 0;
  if (!offset) return;
  const choices = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled),summary"));
  event.preventDefault();
  event.stopPropagation();
  choices[(choices.indexOf(target) + offset + choices.length) % choices.length]?.focus();
}

const labels = { pet: "Pet", feed: "Feed", play: "Play", rest: "Rest" };

export function PactCamp({ game, snap }: Props) {
  const partner = walkingPartner(snap.party, snap.flags);
  const [uid, select] = useState(partner?.uid);
  const [line, say] = useState("");
  const [gesture, setGesture] = useState(0);
  const [gameRound, setRound] = useState(0);
  const [playing, setPlaying] = useState(false);
  const beast = snap.party.find(b => b.uid === uid) ?? snap.party[0];
  if (!beast) return <OverlayPanel title="Camp" onClose={game.cancel}>Your camp is quiet.</OverlayPanel>;
  const traveling = partner?.uid === beast.uid;
  const acorn = acornGame(beast, gameRound);
  const nature = natureOf(beast);
  const memories = sharedMemories(beast, snap.flags);
  const canCare = beast.hp > 0;
  const report = (sentence: string, changed: boolean) => {
    const saved = !changed || game.persist();
    say(sentence + (saved ? "" : snap.saveSessionOnly ? " Session only." : " Not saved yet."));
    setGesture(n => n + 1);
    game.emitPublic();
  };
  return (
    <OverlayPanel title="Camp" className="pact-camp" onClose={game.cancel} onKeyDown={campKeys}
      titleArt={<LanternFire />} footer={<small>{snap.mapName} · {worldClockLabel(snap.worldMinutes)}</small>}>
      <SaveRecoveryStatus game={game} snap={snap} onlyIssues />
      <div role="group" aria-label="Choose a companion" className="pact-party">
        {snap.party.map(b => (
          <button type="button" key={b.uid} aria-pressed={beast.uid === b.uid}
            data-companion-selected={beast.uid === b.uid}
            onClick={() => { select(b.uid); say(""); setPlaying(false); }}>
            <CreaturePicture speciesId={b.speciesId} small alt="" draggable={false} />
            <span>{b.nickname}</span>
          </button>
        ))}
      </div>
      <div className="pact-hearth" data-night={isNight(snap.worldMinutes)}>
        <div className="pact-portrait" data-resting={!canCare} key={beast.uid + "." + gesture}>
          <CreaturePicture speciesId={beast.speciesId} alt={SPECIES[beast.speciesId]!.name} draggable={false} />
        </div>
        <div>
          <small>{nature.nature} · Lv {beast.level}</small>
          <h3>{beast.nickname}</h3>
          <span>Bond {beast.bond ?? 0}</span>
          {traveling && <span className="pact-walking"> · Walking with you</span>}
        </div>
      </div>
      <p role="status" aria-atomic="true" className="pact-voice">
        {line || campObservation(beast, game.mapId, snap.flags, snap.worldMinutes)}
      </p>
      <div role="group" aria-label="Spend time together" className="pact-care">
        {campActions.map(act =>
          <button type="button" key={act} data-pact-action={act} disabled={!canCare} onClick={() => {
            if (game.menu !== "pactCamp" || game.mode !== "world") return;
            const result = shareCamp(game.party, game.flags, beast.uid, act);
            if (result) {
              setPlaying(act === "play");
              report(result.line + (result.gain ? " +1 Bond" : ""), result.fresh);
            }
          }}>{labels[act]}</button>)}
      </div>
      {playing && <section className="pact-acorn" aria-label="Find the acorn">
        <p id="pact-acorn-clue">Your turn. Where is the acorn? {acorn.clue}</p>
        <div className="pact-care">
          {acorn.places.map(place => <button key={place} type="button" aria-describedby="pact-acorn-clue" onClick={event => {
            if (place !== acorn.answer) {
              say("Nothing there. " + beast.nickname + " looks at you expectantly. Try again.");
              return;
            }
            say("You found it! " + beast.nickname + " rolls the acorn back. Play again whenever you like.");
            setRound(n => n + 1);
            setPlaying(false);
            // Keep keyboard focus on the same activity after the three choices disappear.
            event.currentTarget.closest(".pact-camp")?.querySelector<HTMLButtonElement>("[data-pact-action=play]")?.focus();
          }}>{place}</button>)}
        </div>
      </section>}
      <p className="pact-note">Each new activity builds your bond once. Camp uses no items and leaves HP and MP unchanged.</p>
      <button className="pact-walk" type="button" disabled={!canCare} onClick={() => {
        if (game.menu !== "pactCamp" || game.mode !== "world") return;
        if (!chooseWalker(game.party, game.flags, traveling ? null : beast.uid)) return;
        setPlaying(false);
        game.refreshPactArt();
        report(traveling ? "Your companions will rest while you walk." : beast.nickname + " will follow. Battle order stays the same.", true);
      }}>{traveling ? "Walk alone" : "Walk with " + beast.nickname}</button>
      <details className="pact-album" key={beast.uid}>
        <summary>Shared memories · {memories.length}</summary>
        {memories.length ? <ol>{memories.map((story, i) => <li key={i}>{story}</li>)}</ol>
          : <p>Spend time together to mark the first page.</p>}
      </details>
    </OverlayPanel>
  );
}
