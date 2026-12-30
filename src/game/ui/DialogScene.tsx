import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { paintReward } from "../render/treasure.ts";
import type { DialogView } from "../types.ts";
import { isElderhallCandidateBuild } from "../build-flags.ts";
import { PORTRAITS, portraitSource } from "../portraits.ts";
import { SPECIES } from "../content.ts";
import { SpeakerPicture } from "./components/Illustration.tsx";
import { ElementCrests } from "./components/ReliquaryPrimitives";
import "./dialogue.css";

export function FirstPactConfirmation({ dialog, onAccept, onDecline }: {
  dialog: DialogView;
  onAccept: () => void;
  onDecline: () => void;
}) {
  const titleId = useId();
  const textId = useId();
  const popup = useRef<HTMLDialogElement>(null);
  const yes = useRef<HTMLButtonElement>(null);
  const no = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const surface = popup.current;
    const defaultButton = no.current;
    if (!surface || !defaultButton) return;
    defaultButton.autofocus = true;
    surface.showModal();
    return () => {
      const hadFocus = surface.contains(document.activeElement);
      surface.close();
      const active = document.activeElement;
      if (!active || active === document.body || hadFocus || !active.isConnected) {
        document.querySelector<HTMLElement>(".game-canvas")?.focus({ preventScroll: true });
      }
    };
  }, []);

  return (
    <dialog
      ref={popup}
      className="first-pact-confirmation"
      aria-labelledby={titleId}
      aria-describedby={textId}
      onCancel={(event) => {
        event.preventDefault();
        onDecline();
      }}
      onKeyDown={(event) => {
        const onYes = event.target === yes.current;
        switch (event.code) {
          case "ArrowLeft": case "ArrowUp": case "KeyA": case "KeyW":
            if (!event.repeat) yes.current?.focus();
            break;
          case "ArrowRight": case "ArrowDown": case "KeyD": case "KeyS":
            if (!event.repeat) no.current?.focus();
            break;
          case "Tab":
            if (!event.repeat) (onYes ? no : yes).current?.focus();
            break;
          case "KeyZ":
            if (!event.repeat) (onYes ? onAccept : onDecline)();
            break;
          default:
            return;
        }
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <h2 id={titleId}>Make your first pact with {dialog.speaker}?</h2>
      <p id={textId}>{dialog.text}</p>
      <div className="dialog-actions first-pact-actions">
        <button ref={yes} type="button" onClick={onAccept}>Yes</button>
        <button ref={no} type="button" onClick={onDecline}>No</button>
      </div>
    </dialog>
  );
}

function RewardIcon({ item }: { item: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, 16, 16);
    paintReward(ctx, item);
  }, [item]);
  return <span aria-hidden="true" className="reward-icon" data-reward={item}>
    <canvas ref={ref} width={16} height={16} />
  </span>;
}

export function DialogScene({ dialog, imageSource, onAdvance, onBack, onReviewStarter }: {
  dialog: DialogView;
  imageSource?: (key: string) => string | undefined;
  onAdvance: () => void;
  onBack: () => void;
  onReviewStarter: () => void;
}) {
  const textId = useId();
  const primary = useRef<HTMLButtonElement>(null);
  const secondary = useRef<HTMLButtonElement>(null);
  const readingId = useId();
  const content = useRef<HTMLDivElement>(null);
  const scrollButton = useRef<HTMLButtonElement>(null);
  const portrait = dialog.portraitKey ? PORTRAITS[dialog.portraitKey] : null;
  const [failedPortrait, setFailedPortrait] = useState<string | null>(null);
  const candidatePortrait = isElderhallCandidateBuild() && dialog.portraitKey
    ? portraitSource(dialog.portraitKey, true) : null;
  // Tallow has no earlier portrait to fill a reserved slot. Keep the
  // text-only layout through both pages if he arrives before the sheet.
  const [lamplighter] = useState(() => dialog.npcId === "tallow" ? imageSource?.("cameo_tallow") : undefined);
  const portraitUrl = (dialog.portraitKey && imageSource?.(`portrait_${dialog.portraitKey}`)) ||
    (dialog.npcId === "tallow" && lamplighter) || candidatePortrait || portrait?.src;
  const showPortrait = portraitUrl && portraitUrl !== failedPortrait;
  const duplicateNonCommittingClose = !dialog.commits
    && dialog.primaryLabel === "Close"
    && dialog.secondaryLabel === "Close";
  const secondaryLabel = duplicateNonCommittingClose ? null : dialog.secondaryLabel;
  const starterSpecies = dialog.speciesId && dialog.commits ? SPECIES[dialog.speciesId] : undefined;
  const pactReflection = isElderhallCandidateBuild() && showPortrait && dialog.npcId === "rowan" && dialog.speciesId;
  const separateHeading = starterSpecies || pactReflection;
  const starterInspection = Boolean(starterSpecies);
  const pageCount = dialog.pageCount > 1 ? (
    <span className="dialog-page-count" role="group" aria-label={`Page ${dialog.page} of ${dialog.pageCount}`}>
      {dialog.page} / {dialog.pageCount}
    </span>
  ) : null;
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
  useLayoutEffect(() => {
    const region = content.current;
    if (!region) return;
    region.scrollTop = 0;
    // The copy, portrait and panel can all resize after fonts or artwork
    // arrive. A visual cue must follow the scroll position on this page.
    const update = () => {
      const remaining = region.scrollHeight - region.clientHeight;
      const more = region.scrollTop < remaining - 1;
      if (!more && document.activeElement === scrollButton.current) {
        region.focus({ preventScroll: true });
      }
      if (remaining < 2) delete region.dataset.reading;
      else region.dataset.reading = more ? "more" : "end";
    };
    // Showing the scroll cue reserves a 44px column beside this region.
    // Changing that column during resize delivery resizes the observed text
    // itself, notably when rotating the naming prompt at enlarged text.
    let pending: number | undefined;
    const observer = new ResizeObserver(() => {
      if (pending !== undefined) return;
      pending = requestAnimationFrame(() => {
        pending = undefined;
        update();
      });
    });
    observer.observe(region);
    for (const child of region.children) observer.observe(child);
    region.addEventListener("scroll", update, { passive: true });
    update();
    return () => {
      region.removeEventListener("scroll", update);
      observer.disconnect();
      if (pending !== undefined) cancelAnimationFrame(pending);
      delete region.dataset.reading;
    };
  }, [dialog.revision, dialog.text, showPortrait]);
  const scrollPage = (direction: number) => {
    const region = content.current;
    // Overlap the previous view so that a line cut at the edge is readable.
    if (region) region.scrollTop += direction * region.clientHeight * 0.75;
  };
  const back = () => {
    onBack();
    // After Back reaches a page where the secondary action is disabled,
    // the still-mounted primary action keeps keyboard users in the dialogue.
    if (secondary.current === document.activeElement) primary.current?.focus({ preventScroll: true });
  };

  return (
    <div
      className={`dialog-scene${showPortrait ? " dialog-scene-npc" : ""}${showPortrait && (candidatePortrait || lamplighter || portrait?.src?.endsWith(".png")) ? " dialog-scene-pixel" : ""}${starterSpecies ? " dialog-scene-starter" : ""}${narration ? " dialog-scene-narration" : ""}`}
      data-field-note={dialog.kind === "sign" || dialog.kind === "chest" ? dialog.kind : undefined}
      data-npc-id={dialog.npcId ?? undefined}
      role="dialog"
      aria-label={dialog.speaker || (dialog.kind === "chest" ? "Chest" : "Story")}
    >
      {showPortrait ? (
        <div className="dialog-portrait" aria-hidden="true">
          <SpeakerPicture key={dialog.portraitKey ?? dialog.npcId} speaker={dialog.portraitKey ?? "tallow"}
            fallback={portraitUrl} onFailure={() => setFailedPortrait(portraitUrl)} />
        </div>
      ) : null}
      <div
        className={`dialog${showPortrait ? " dialog-panel" : ""}`}
        data-portrait={dialog.portraitKey ?? "none"}
        onKeyDown={(event) => {
          // The game confirm shortcut must follow the actual focused control,
          // including the scroll button and non-committing options.
          if (event.code === "KeyZ" && event.target instanceof HTMLButtonElement) {
            event.preventDefault();
            event.stopPropagation();
            if (!event.repeat) event.target.click();
            return;
          }
          const region = content.current;
          if (!region?.dataset.reading) return;
          switch (event.key) {
            case "PageDown": scrollPage(1); break;
            case "PageUp": scrollPage(-1); break;
            case "Home": region.scrollTop = 0; break;
            case "End": region.scrollTop = region.scrollHeight; break;
            default: return;
          }
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        {starterSpecies ? (
          <div className="dialog-starter-heading">
            {speciesArt}
            <div>{nameplate}<ElementCrests elements={starterSpecies.elements} /></div>
            {pageCount}
          </div>
        ) : pactReflection ? (
          <div className="dialog-pact-heading">{speciesArt}{nameplate}</div>
        ) : null}
        <div className="dialog-reading">
          <button
            ref={scrollButton}
            className="dialog-scroll"
            type="button"
            aria-label="Scroll dialogue down"
            aria-controls={readingId}
            onClick={() => scrollPage(1)}
          />
          <div
            className="dialog-content"
            id={readingId}
            ref={content}
            tabIndex={0}
            onKeyDown={(event) => {
              if (["ArrowUp", "ArrowDown", " "].includes(event.key)) event.stopPropagation();
              if (event.code === "KeyZ" || event.key === "Enter") event.stopPropagation();
            }}
          >
            {dialog.treasure ? <RewardIcon key={dialog.revision} item={dialog.treasure.item} /> : null}
            {separateHeading ? null : speciesArt}
            <div className="dialog-copy">
              {separateHeading ? null : nameplate}
              <p className="dialog-text" id={textId} aria-live="polite" aria-atomic="true">{dialog.text}</p>
            </div>
          </div>
        </div>
        <div className="dialog-actions">
          {secondaryLabel ? (
            <button key={`back-${dialog.revision}`} type="button" className="dialog-back" ref={secondary} onClick={back}>
              {secondaryLabel}
            </button>
          ) : null}
          {starterInspection ? null : pageCount}
          {starterInspection && dialog.last && dialog.pageCount > 1 ? (
            <button key={`review-${dialog.revision}`} type="button" className="dialog-review" onClick={onReviewStarter}>
              Back
            </button>
          ) : null}
          <button key={`next-${dialog.revision}`} type="button" className="dialog-next" aria-describedby={textId} ref={primary} onClick={onAdvance}>
            {dialog.primaryLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
