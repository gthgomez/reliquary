import { useEffect, useId, useRef, useState } from "react";
import type { DialogView } from "../types.ts";
import { isElderhallCandidateBuild } from "../build-flags.ts";
import { PORTRAITS, portraitSource } from "../portraits.ts";
import { SPECIES } from "../content.ts";
import { ElementCrests } from "./components/ReliquaryPrimitives";
import "./dialogue.css";

export function DialogScene({ dialog, imageSource, onAdvance, onBack }: {
  dialog: DialogView;
  imageSource?: (key: string) => string | undefined;
  onAdvance: () => void;
  onBack: () => void;
}) {
  const textId = useId();
  const primary = useRef<HTMLButtonElement>(null);
  const secondary = useRef<HTMLButtonElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const portrait = dialog.portraitKey ? PORTRAITS[dialog.portraitKey] : null;
  const [failedPortrait, setFailedPortrait] = useState<string | null>(null);
  const candidatePortrait = isElderhallCandidateBuild() && dialog.portraitKey
    ? portraitSource(dialog.portraitKey, true) : null;
  const portraitUrl = (dialog.portraitKey && imageSource?.(`portrait_${dialog.portraitKey}`)) || candidatePortrait || portrait?.src;
  const showPortrait = portraitUrl && portraitUrl !== failedPortrait;
  const duplicateNonCommittingClose = !dialog.commits
    && dialog.primaryLabel === "Close"
    && dialog.secondaryLabel === "Close";
  const secondaryLabel = duplicateNonCommittingClose ? null : dialog.secondaryLabel;
  const starterSpecies = dialog.speciesId && dialog.commits ? SPECIES[dialog.speciesId] : undefined;
  const starterInspection = Boolean(starterSpecies);
  const narration = !dialog.speaker && !dialog.commits && !dialog.speciesId;
  const speciesArt = dialog.speciesId
    ? <img className="dialog-species" src={imageSource?.(`sprite_${dialog.speciesId}`) ?? `/game/sprites/${dialog.speciesId}.png`} alt="" draggable={false} />
    : null;
  const nameplate = portrait || dialog.speaker ? (
    <div className="dialog-nameplate">
      {portrait ? <span className="dialog-role">{portrait.role}</span> : null}
      {dialog.speaker ? <span className="dialog-name">{dialog.speaker}</span> : null}
    </div>
  ) : null;
  useEffect(() => {
    const previousFocus = document.activeElement;
    primary.current?.focus({ preventScroll: true });
    return () => {
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected && document.activeElement === document.body) {
        if (previousFocus.closest(".hud, .touch")) {
          document.querySelector<HTMLElement>(".game-canvas")?.focus({ preventScroll: true });
        } else {
          previousFocus.focus({ preventScroll: true });
        }
      }
    };
  }, []);
  useEffect(() => {
    if (document.activeElement === document.body) primary.current?.focus({ preventScroll: true });
  }, [dialog.revision]);
  useEffect(() => {
    if (content.current) content.current.scrollTop = 0;
  }, [dialog.text]);
  const back = () => {
    onBack();
    // After Back reaches a page where the secondary action is disabled,
    // the still-mounted primary action keeps keyboard users in the dialogue.
    if (secondary.current === document.activeElement) primary.current?.focus({ preventScroll: true });
  };

  return (
    <div
      className={`dialog-scene${showPortrait ? " dialog-scene-npc" : ""}${showPortrait && (candidatePortrait || portrait?.src?.endsWith(".png")) ? " dialog-scene-pixel" : ""}${starterInspection ? " dialog-scene-starter" : ""}${narration ? " dialog-scene-narration" : ""}`}
      data-npc-id={dialog.npcId ?? undefined}
      role="dialog"
      aria-label={dialog.speaker || "Story"}
    >
      {showPortrait ? (
        <div className="dialog-portrait" aria-hidden="true">
          <img src={portraitUrl} alt="" draggable={false} onError={() => setFailedPortrait(portraitUrl)} />
        </div>
      ) : null}
      <div className={`dialog${showPortrait ? " dialog-panel" : ""}`} data-portrait={dialog.portraitKey ?? "none"}>
        {starterSpecies ? (
          <div className="dialog-starter-heading">
            {speciesArt}
            <div>{nameplate}<ElementCrests elements={starterSpecies.elements} /></div>
          </div>
        ) : null}
        <div
          className="dialog-content"
          ref={content}
          tabIndex={0}
          onKeyDown={(event) => {
            if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(event.key)) event.stopPropagation();
          }}
        >
          {starterInspection ? null : speciesArt}
          <div className="dialog-copy">
            {starterInspection ? null : nameplate}
            <p className="dialog-text" id={textId} aria-live="polite" aria-atomic="true">{dialog.text}</p>
          </div>
        </div>
        <div className="dialog-actions">
          {secondaryLabel ? (
            <button key={`back-${dialog.revision}`} type="button" className="dialog-back" ref={secondary} onClick={back}>
              {secondaryLabel}
            </button>
          ) : null}
          {dialog.pageCount > 1 ? (
            <span className="dialog-page-count" role="group" aria-label={`Page ${dialog.page} of ${dialog.pageCount}`}>
              {dialog.page} / {dialog.pageCount}
            </span>
          ) : null}
          <button key={`next-${dialog.revision}`} type="button" className="dialog-next" aria-describedby={textId} ref={primary} onClick={onAdvance}>
            {dialog.primaryLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
