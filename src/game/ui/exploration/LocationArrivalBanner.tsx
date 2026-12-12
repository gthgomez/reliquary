import { useLayoutEffect, useRef } from "react";
import type { ReliquaryGame } from "../../engine.ts";
import { messageClearance, placeArrival } from "../ui-geometry.ts";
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
    let margin = 0, origin = 0, painted = 0, namedInHud = false, clearCenter = false;
    const measure = () => {
      top = label.offsetTop + (banner?.offsetTop ?? 0);
      height = (banner ?? label).offsetHeight;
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
      const edge = viewport.getBoundingClientRect().top;
      margin = stage ? edge - stage.getBoundingClientRect().top : 0;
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
    const stop = game.trackArrival((head, feet) => {
      const y = origin + head * painted, bottom = origin + feet * painted;
      // A confirmation is a single readable block. It has no duplicate
      // in the HUD. Keep the live message intact even on a short screen.
      const { shift, separate } = name && lore
        ? placeArrival(y, bottom, top, height, heading, description, available, namedInHud, clearCenter)
        : { shift: messageClearance(y, bottom, top, height, available, margin), separate: null };
      if (previous !== shift) {
        if (name) name.style.opacity = shift === null ? "0" : "";
        label.style.translate = shift ? `0 ${shift}px` : "";
        previous = shift;
      }
      if (lore && extra !== separate) {
        // Keep the paragraph measured and available to screen readers.
        lore.style.opacity = separate === null ? "0" : "";
        lore.style.translate = separate ? `0 ${separate}px` : "";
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

export function FieldMessage({ game, kind, message }: {
  game: ReliquaryGame;
  kind: string;
  message: string;
}) {
  const overlay = useNoticePosition(game, game.mapId, message);
  return (
    <div ref={overlay} className="app-status app-status-backed" data-notice-kind={kind}>
      <p role="status">{message}</p>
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
        <p role="status">Chronicle · {discoveryLabel} — {arrival.name}</p>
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
