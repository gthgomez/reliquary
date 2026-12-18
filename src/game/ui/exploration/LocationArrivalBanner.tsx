import { useLayoutEffect, useRef } from "react";
import type { ReliquaryGame } from "../../engine.ts";
import { hallStory, messageClearance, pactGap, placeArrival, needsBriefNotice, receiptOffset } from "../ui-geometry.ts";
import { LOCATION_DESCRIPTIONS } from "../../maps/location-descriptions.ts";
import type { LocationArrival } from "../../types.ts";

const discoveryLabels = {
  settlement: "Settlement reached",
  route: "Route found",
  region: "Region discovered",
  hidden: "Location discovered",
} as const;

function useNoticePosition(game: ReliquaryGame, mapId: string, notice: string | number) {
  const overlay = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const label = overlay.current;
    const viewport = label?.parentElement;
    const banner = label?.querySelector<HTMLElement>(".location-arrival-banner");
    const name = label?.querySelector<HTMLElement>(".location-arrival-name");
    const lore = label?.querySelector<HTMLElement>(".location-arrival-description");
    const canvas = viewport?.querySelector<HTMLCanvasElement>(".game-canvas");
    if (!label || !viewport || !canvas) return;

    // Measure at mount and resize only. Read the final painted position,
    // including the camera correction and fractional movement between tiles.
    let top = 0, height = 0, heading = 0, description = 0, available = 0;
    const place = viewport.querySelector<HTMLElement>(".hud-place");
    const stage = viewport.closest(".stage");
    const detail = label.querySelector<HTMLElement>(".field-detail");
    const summary = label.querySelector<HTMLElement>(".field-summary");
    let expanded = 0, brief = 0;
    let margin = 0, origin = 0, painted = 0, namedInHud = false, clearCenter = false;
    let leftRoom = 0, rightRoom = 0, span = 0, messageWidth = 0, loreWidth = 0;
    const measure = () => {
      top = label.offsetTop + (banner?.offsetTop ?? 0);
      height = (banner ?? label).offsetHeight;
      if (detail && summary) {
        const frame = height - detail.parentElement!.offsetHeight;
        expanded = frame + detail.scrollHeight;
        brief = frame + summary.scrollHeight;
      }
      heading = name?.offsetHeight ?? 0;
      description = lore?.offsetHeight ?? 0;
      available = viewport.clientHeight;
      namedInHud = !!name && !!place && place.textContent === name.textContent && place.clientWidth > 0
        && place.scrollWidth <= place.clientWidth + 1;
      // Framed rooms have a shorter painting centered inside the stage.
      // Only the canvas, including its contain fit, carries the player.
      const rect = canvas.getBoundingClientRect();
      const style = getComputedStyle(canvas);
      clearCenter = style.getPropertyValue("--arrival-clear-center").trim() === "1";
      painted = style.objectFit === "contain" && canvas.width
        ? Math.min(rect.height, rect.width * canvas.height / canvas.width) : rect.height;
      const frame = viewport.getBoundingClientRect();
      const safe = stage?.getBoundingClientRect() ?? frame;
      const edge = frame.top;
      margin = edge - safe.top;
      const center = frame.left + frame.width / 2;
      leftRoom = center - safe.left;
      rightRoom = safe.right - center;
      span = style.objectFit === "contain" && canvas.height ? painted * canvas.width / canvas.height : rect.width;
      messageWidth = label.offsetWidth;
      loreWidth = lore?.offsetWidth ?? 0;
      origin = rect.top - edge + (rect.height - painted) / 2;
    };
    const observer = new ResizeObserver(measure);
    observer.observe(label);
    if (name) observer.observe(name);
    if (lore) observer.observe(lore);
    if (stage) observer.observe(stage);
    observer.observe(viewport);
    observer.observe(canvas);
    const hud = viewport.querySelector(".top-stack");
    if (hud) observer.observe(hud);
    if (place) observer.observe(place);
    measure();
    let previous: number | null | undefined, extra: number | null | undefined;
    let concise: boolean | undefined;
    let belowControls: boolean | undefined;
    let horizontal = 0, loreOffset = 0;
    const stop = game.trackArrival((head, feet, people) => {
      const y = origin + head * painted, bottom = origin + feet * painted;
      if (detail && summary) {
        const compact = needsBriefNotice(expanded, brief, top, available, margin, Math.round(bottom - y));
        if (concise !== compact) label.toggleAttribute("data-brief", compact);
        concise = compact;
        height = compact ? brief : expanded;
      }
      let { shift, separate } = name && lore
        ? placeArrival(y, bottom, top, height, heading, description, available, namedInHud, clearCenter)
        : { shift: messageClearance(y, bottom, top, height, available, margin), separate: null };
      if (lore && mapId === "warden_hall" && people.length) {
        if (shift !== null) {
          const title = hallStory(people, origin, painted, available, top, y, bottom,
            separate === null ? heading : height, top + shift, heading);
          if (title !== top + shift) {
            shift = title - top;
            if (separate !== null) separate = 0;
          }
        }
        if (separate !== null) {
          const baseline = top + (shift ?? 0) + height - description;
          const after = shift === null ? top : top + shift + heading;
          separate = hallStory(people, origin, painted, available, after, y, bottom, description, baseline + separate) - baseline;
        }
      }
      if (clearCenter && mapId === "grove" && people.length) {
        if (lore && separate !== null) {
          const baseline = top + (shift ?? 0) + height - description;
          const after = Math.max(bottom, shift === null ? top : top + shift + heading);
          const middle = pactGap(people, origin, painted, available, after, description, baseline + separate);
          if (middle !== null) separate = middle - baseline;
        } else if (!name && shift !== null) {
          const middle = pactGap(people, origin, painted, available, Math.max(bottom, top), height, top + shift);
          if (middle !== null) shift = middle - top;
        }
      }
      const x = !name && clearCenter && shift !== null && top + shift >= available / 2 + 68
        ? receiptOffset(people, top + shift - origin, height, messageWidth, span, painted, leftRoom, rightRoom)
        : 0;
      if (previous !== shift || horizontal !== x) {
        if (name) name.style.opacity = shift === null ? "0" : "";
        label.style.translate = shift || x ? `${x}px ${shift ?? 0}px` : "";
        previous = shift;
        horizontal = x;
      }
      // On a short landscape screen the taller thumb control extends
      // 54px below center. Allow space for its inset and text shadow.
      const lower = clearCenter && separate !== null
        && top + (shift ?? 0) + height + separate - description >= available / 2 + 68;
      if (lore && lower !== belowControls) {
        lore.toggleAttribute("data-below-controls", lower);
        belowControls = lower;
      }
      // A pinned objective can bring Gateward under the last line.
      // Use the same fixed side positions as a save, below both thumbs.
      const storyX = lower && mapId === "elderhall" && separate !== null
        ? receiptOffset(people, top + (shift ?? 0) + height + separate - description - origin,
          description, loreWidth, span, painted, leftRoom, rightRoom)
        : 0;
      if (lore && (extra !== separate || loreOffset !== storyX)) {
        // Keep the paragraph measured and available to screen readers.
        lore.style.opacity = separate === null ? "0" : "";
        lore.style.translate = storyX || separate ? `${storyX}px ${separate ?? 0}px` : "";
        loreOffset = storyX;
        extra = separate;
      }
    });
    return () => {
      stop();
      observer.disconnect();
    };
  }, [game, mapId, notice]);
  return overlay;
}

function MessageText({ message, brief }: { message: string; brief?: string }) {
  return (
    <p role="status">
      {brief ? <>
        <span className="field-detail">{message}</span>
        <span className="field-summary" aria-hidden="true">{brief}</span>
      </> : message}
    </p>
  );
}

export function FieldMessage({ game, kind, message, brief }: {
  game: ReliquaryGame;
  kind: string;
  message: string;
  brief?: string;
}) {
  const overlay = useNoticePosition(game, game.mapId, message);
  return (
    <div ref={overlay} className="app-status app-status-backed" data-notice-kind={kind}>
      <MessageText message={message} brief={brief} />
    </div>
  );
}

export function LocationArrivalBanner({ game, arrival, durationMs, mapId }: {
  game: ReliquaryGame;
  arrival: LocationArrival;
  durationMs: number;
  mapId: string;
}) {
  const overlay = useNoticePosition(game, mapId, arrival.sequence);
  const description = LOCATION_DESCRIPTIONS[arrival.mapId] ?? arrival.region;
  const discoveryLabel = arrival.discoveryKind ? discoveryLabels[arrival.discoveryKind] : undefined;

  if (arrival.mapId !== mapId) {
    return discoveryLabel ? (
      <div ref={overlay} className="app-status app-status-backed" data-notice-kind="discovery">
        <MessageText message={`Chronicle · ${discoveryLabel} — ${arrival.name}`} brief={`Chronicle · ${arrival.name}`} />
      </div>
    ) : null;
  }

  return (
    <div ref={overlay} className="location-arrival" role="status" aria-live="polite" aria-atomic="true">
      <div
        className="location-arrival-banner"
        key={arrival.sequence}
        data-location={arrival.mapId}
        style={{ animationDuration: `${durationMs}ms` }}
      >
        <span className="location-arrival-name">{arrival.name}</span>
        <span className="location-arrival-description">{description}</span>
        {discoveryLabel ? <span className="sr-only">{discoveryLabel}</span> : null}
      </div>
    </div>
  );
}
