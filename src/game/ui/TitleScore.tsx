import { useEffect, useState } from "react";
import { isMuted, startTitleMusic, stopTitleMusic } from "../audio.ts";
import type { RoadPeriod } from "./old-road.ts";
import "./title-score.css";

export function TitleScore({ period, inert }: { period: RoadPeriod; inert: boolean }) {
  const [playing, setPlaying] = useState(false);
  useEffect(() => () => stopTitleMusic(), []);
  const muted = isMuted();
  const label = muted ? "Game sound is off in Journey settings" : playing ? "Stop title music" : "Play title music";
  return (
    <button
      type="button"
      className="title-score"
      disabled={muted}
      hidden={inert}
      inert={inert}
      aria-pressed={playing && !muted}
      aria-label="Title music"
      title={label}
      onClick={() => {
        if (playing) stopTitleMusic();
        setPlaying(!playing && startTitleMusic(period, () => setPlaying(false)));
      }}
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M8 18V6l13-3v12M8 10l13-3" />
        <ellipse cx="5.5" cy="18" rx="2.5" ry="2" fill="currentColor" />
        <ellipse cx="18.5" cy="15" rx="2.5" ry="2" fill="currentColor" />
        {(!playing || muted) && <path d="M3 2l18 20" />}
      </svg>
    </button>
  );
}
