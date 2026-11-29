import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { currentStats, SPECIES } from "../../content.ts";
import { FIXED_ENCOUNTERS } from "../../encounters.ts";
import type { ReliquaryGame } from "../../engine.ts";
import { SAVE_RESUMED_MESSAGE } from "../../save.ts";
import type { BattleSpeed, BattleState, Snapshot } from "../../types.ts";
import { BATTLE_SIGILS } from "../../world/encounters.ts";
import type { BattleCommand } from "../../world/encounters.ts";
import { BattleActionDetails } from "./BattleActionDetails.tsx";
import { BattleActionGrid } from "./BattleActionGrid.tsx";
import { BattleFooter } from "./BattleFooter.tsx";
import { BattleStatusCard } from "./BattleStatusCard.tsx";
import { BattleSubmenu } from "./BattleSubmenu.tsx";
import {
  battleCommandSlots,
  commandForEngineIndex,
  firstAvailableCommand,
  nextBattleCommand,
} from "./battle-commands.ts";
import { resolveBattleActionDetails, type ActionDetails } from "./battle-action-details.ts";
import { battlePanelHeading } from "../battle-chrome.ts";
import { Toast } from "../Overlays.tsx";
import { BattleRewardPanel } from "../progression/BattleRewardPanel.tsx";
import { useOverlayFocusTrap } from "../useOverlayFocusTrap.ts";
import "./battle.css";

const SUBMENU_PHASES = new Set<BattleState["phase"]>(["skills", "items", "party", "bind"]);
const INERT_PHASES = new Set<BattleState["phase"]>(["anim", "catch", "intro"]);

function outcomeDetails(phase: BattleState["phase"], message: string): ActionDetails {
  const title = phase === "win" ? "Victory" : "Defeat";
  return {
    title,
    description: message,
    meta: [],
    chips: [],
    availability: "ready",
    note: phase === "lose" ? "You wake in Elderhall; the road keeps its price." : "Continue to return to the road.",
    ariaLabel: `${title}. ${message}`,
  };
}

export function BattleHud({ game, snap }: { game: ReliquaryGame; snap: Snapshot }) {
  const b = snap.battle;
  const skillIds = game.battleSkillIds();
  const slots = useMemo(
    () => (b ? battleCommandSlots(b) : []),
    // Commands only change when encounter permissions change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [b?.canBind, b?.canFlee],
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const recapRef = useRef<HTMLElement>(null);
  const recapReturnRef = useRef<HTMLElement | null>(null);
  const [focusCommand, setFocusCommand] = useState<BattleCommand>(
    () => firstAvailableCommand(slots) ?? "Strike",
  );
  const [recapOpen, setRecapOpen] = useState(false);
  const [detailsPhase, setDetailsPhase] = useState<BattleState["phase"] | null>(null);
  const [touchInput, setTouchInput] = useState(false);
  useOverlayFocusTrap(recapRef, recapOpen);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const status = statusRef.current;
    if (!root || !status) return;
    const measure = () => {
      const frame = root.getBoundingClientRect();
      const bottom = status.getBoundingClientRect().bottom;
      game.setBattleStatusBottomRatio(frame.height > 0 ? (bottom - frame.top) / frame.height : null);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    observer.observe(status);
    return () => {
      observer.disconnect();
      game.setBattleStatusBottomRatio(null);
    };
  }, [game]);

  useEffect(() => {
    const coarse = typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
    setTouchInput(coarse || (typeof navigator !== "undefined" && navigator.maxTouchPoints > 0));
  }, []);

  useEffect(() => {
    if (!recapOpen) {
      const target = recapReturnRef.current;
      recapReturnRef.current = null;
      if (target?.isConnected && !target.matches(":disabled")) target.focus({ preventScroll: true });
      return;
    }
    const panel = recapRef.current;
    const target = panel?.querySelector<HTMLElement>(".battle-recap") ?? panel;
    target?.focus({ preventScroll: true });
  }, [recapOpen]);

  const openRecap = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) recapReturnRef.current = document.activeElement;
    setRecapOpen(true);
  }, []);

  const phase = b?.phase ?? "command";
  const submenu = SUBMENU_PHASES.has(phase);
  const commandPhase = phase === "command";
  const inert = INERT_PHASES.has(phase);

  useEffect(() => {
    setDetailsPhase(null);
  }, [b?.phase]);

  // Keep the local highlight honest when the engine moves its own selection
  // (submenu back, forced switch, new turn).
  useEffect(() => {
    if (!b || b.phase !== "command") return;
    const mapped = commandForEngineIndex(slots, b.menuIndex);
    if (mapped) setFocusCommand(mapped);
    // slots are derived from canBind/canFlee; menuIndex is the authority.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b?.phase, b?.menuIndex, b?.canBind, b?.canFlee]);

  // Focus follows the visible selection so keyboard play never requires a
  // mouse. Pointer-only sessions still get a focus ring inside the dock.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const active = document.activeElement;
    const ownsFocus = !active || active === document.body || root.contains(active);
    if (!ownsFocus) return;
    const selector = b && b.phase === "command"
      ? `[data-command="${focusCommand}"]`
      : b && SUBMENU_PHASES.has(b.phase)
        ? `[data-battle-row="${b.menuIndex}"]`
        : b && (b.phase === "win" || b.phase === "lose")
          ? ".battle-continue"
          : null;
    if (!selector) return;
    const target = root.querySelector<HTMLElement>(selector);
    if (!target) return;
    target.focus({ preventScroll: true });
    if (b && SUBMENU_PHASES.has(b.phase)) {
      // Scrolling the focused row into view inside the dock's own scroller is
      // required: the body is much shorter than the list on compact screens.
      target.scrollIntoView({ block: "nearest" });
    }
  }, [b?.phase, b?.menuIndex, focusCommand]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectCommand = useCallback((command: BattleCommand, sound: boolean) => {
    const slot = slots.find((entry) => entry.id === command);
    setFocusCommand(command);
    if (slot?.available) game.previewBattleCommand(command);
    if (sound) game.playMenuCue();
    requestAnimationFrame(() => {
      rootRef.current?.querySelector<HTMLElement>(`[data-command="${command}"]`)?.focus({ preventScroll: true });
    });
    // slots are cheap and derived from the live battle flags.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, b?.canBind, b?.canFlee]);

  const moveList = useCallback((delta: number) => {
    if (!b) return;
    const count = b.phase === "skills"
      ? skillIds.length
      : b.phase === "items"
        ? game.usableItems().length
        : b.phase === "bind"
          ? BATTLE_SIGILS.filter((id) => (snap.inventory[id] ?? 0) > 0).length
          : b.phase === "party"
            ? snap.party.length
            : 0;
    if (count <= 1) return;
    const enabled = (index: number): boolean => index >= 0 && index < count;
    let next = b.menuIndex;
    for (let step = 0; step < count; step += 1) {
      next = (next + delta + count) % count;
      if (enabled(next)) break;
    }
    if (next === b.menuIndex) return;
    game.previewBattle(next);
    game.playMenuCue();
  }, [b, game, skillIds, snap]);

  const onKeyDown = useCallback((event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!b) return;
    const key = event.key.toLowerCase();
    if (key === "escape") {
      const details = rootRef.current?.querySelector<HTMLDetailsElement>(".battle-detail-expansion[open]");
      if (details) {
        event.preventDefault();
        event.stopPropagation();
        details.open = false;
        setDetailsPhase(null);
        const returnTarget = rootRef.current?.querySelector<HTMLElement>(".battle-submenu-details")
          ?? details.querySelector<HTMLElement>("summary");
        returnTarget?.focus({ preventScroll: true });
        return;
      }
    }
    if (event.target instanceof HTMLElement && event.target.closest(".battle-details-panel")) {
      const details = event.target.closest<HTMLDetailsElement>(".battle-detail-expansion[open]");
      if (key === "escape" && details) {
        event.preventDefault();
        event.stopPropagation();
        details.open = false;
        details.querySelector("summary")?.focus();
        return;
      }
      // Leave reading keys to the native scroller and Escape to battle cancel.
      if (key !== "escape") event.stopPropagation();
      return;
    }
    const arrows: Record<string, "up" | "down" | "left" | "right"> = {
      arrowup: "up",
      w: "up",
      arrowdown: "down",
      s: "down",
      arrowleft: "left",
      a: "left",
      arrowright: "right",
      d: "right",
    };
    const inRecap = event.target instanceof HTMLElement && !!event.target.closest("#battle-recap-panel");
    if (inRecap) {
      // The log is a reading surface: let arrows scroll it and let Escape/H
      // close it. Never move the hidden command grid underneath.
      if (key === "escape" || key === "h") {
        event.preventDefault();
        event.stopPropagation();
        setRecapOpen(false);
      }
      return;
    }
    if (recapOpen) {
      if (key === "escape" || key === "h") {
        event.preventDefault();
        event.stopPropagation();
        setRecapOpen(false);
        return;
      }
      if (arrows[key]) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
    }
    // Z is a supported confirm key even though the footer advertises Enter.
    // A disabled slot must never let Z execute the last live engine index.
    if (key === "z" && b.phase === "command") {
      const selectedSlot = slots.find((slot) => slot.id === focusCommand);
      if (!selectedSlot?.available) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
    }
    if (key === "h") {
      event.preventDefault();
      event.stopPropagation();
      openRecap();
      return;
    }
    if (arrows[key]) {
      event.preventDefault();
      event.stopPropagation();
      if (b.phase === "command") {
        const grid = event.currentTarget.querySelector(".battle-action-grid");
        // Read the column count that CSS uses to lay out the current grid.
        // This also handles a rotation between key presses.
        const columns = grid ? Number(getComputedStyle(grid).getPropertyValue("--battle-command-columns")) : 0;
        const next = nextBattleCommand(slots, focusCommand, arrows[key], columns || undefined);
        if (next) selectCommand(next, true);
        return;
      }
      if (SUBMENU_PHASES.has(b.phase)) {
        moveList(arrows[key] === "up" || arrows[key] === "left" ? -1 : 1);
      }
    }
  }, [b, focusCommand, moveList, openRecap, recapOpen, selectCommand, slots]);

  if (!b) return null;

  const me = snap.party[b.playerIndex] ?? null;
  const foe = b.foes[b.foeIndex] ?? null;
  const meStats = me ? currentStats(me) : null;
  const foeStats = foe ? currentStats(foe) : null;
  const message = b.log[b.log.length - 1] ?? "Choose an action.";
  // `history` is the durable, ordered battle record. Keep recap as a
  // compatibility fallback for old snapshots and callers during migration.
  const battleHistory = (b as BattleState & { history?: string[] }).history;
  const retainedHistory = battleHistory && battleHistory.length > 0 ? battleHistory : b.recap;
  const hasRecap = retainedHistory.length > 0;
  const visibleLog = hasRecap ? retainedHistory : b.log;

  const usableItemIds = game.usableItems();
  const bindIds = BATTLE_SIGILS.filter((id) => (snap.inventory[id] ?? 0) > 0);
  const details = phase === "win" || phase === "lose"
    ? outcomeDetails(phase, message)
    : resolveBattleActionDetails({
        phase,
        command: focusCommand,
        canBind: b.canBind,
        canFlee: b.canFlee,
        playerIndex: b.playerIndex,
        party: snap.party,
        inventory: snap.inventory,
        skillIds,
        foe,
        foeElements: foe ? SPECIES[foe.speciesId]?.elements : undefined,
        bindChance: (id) => game.battleBindChance(id),
        usableItemIds,
        bindIds,
        menuIndex: b.menuIndex,
        itemEligible: (id) => game.battleItemHasEffect(id),
        skillAccuracy: (id) => game.battleSkillAccuracy(id),
      });

  const forcedSwitch = phase === "party" && !!me && me.hp <= 0;
  const showBack = submenu && !forcedSwitch;
  const showContinue = phase === "win" || phase === "lose";
  const terminalReward = phase === "win" && b.reward ? b.reward : null;
  const panelHeading = submenu ? battlePanelHeading(phase) : null;
  const recapVisibleInBody = showContinue && hasRecap;

  return (
    <div className={`battle-ui battle-hud${touchInput ? " is-touch" : ""}`} ref={rootRef} onKeyDown={onKeyDown}>
      <div className="battle-status-zone" ref={statusRef}>
        {me && meStats ? <BattleStatusCard side="player" beast={me} stats={meStats} imageSource={game.imageSource(`sprite_${me.speciesId}`)} /> : null}
        {foe && foeStats ? <BattleStatusCard side="foe" beast={foe} stats={foeStats} imageSource={game.imageSource(`sprite_${foe.speciesId}`)} showMana={false} trainerName={b.trainerName} sanctuary={Boolean(b.encounterId && FIXED_ENCOUNTERS[b.encounterId]?.uniqueBinding)} intent={["command", "skills", "party", "items", "bind"].includes(phase) ? game.battleFoeIntent()?.name : undefined} /> : null}
        {snap.toast ? <Toast text={snap.toast} className={snap.toast === SAVE_RESUMED_MESSAGE
          ? "battle-toast battle-toast-resumed"
          : "battle-toast"} /> : null}
      </div>

      <div className="battle-controls" data-battle-phase={b.phase}
        data-routine-reward={terminalReward?.experience.length === 1 &&
          terminalReward.experience.every((award) => !award.levels.length && !award.evolutionReady) ? "true" : undefined}>
        <div className={`battle-dock-main${terminalReward ? " is-terminal" : ""}`}>
          <section className="battle-command-panel" aria-label="Battle actions">
            <div className="battle-controls-body">
              {panelHeading ? <p className="battle-panel-title">{panelHeading}</p> : null}
              {commandPhase ? (
                <BattleActionGrid
                  slots={slots}
                  selected={focusCommand}
                  onFocusCommand={(command) => selectCommand(command, false)}
                  onActivateCommand={(command) => game.chooseBattleCommand(command)}
                />
              ) : null}
              {inert ? (
                <BattleActionGrid
                  slots={slots}
                  selected={focusCommand}
                  locked
                  onFocusCommand={() => {}}
                  onActivateCommand={() => {}}
                />
              ) : null}
              {submenu ? (
                <BattleSubmenu
                  phase={phase}
                  menuIndex={b.menuIndex}
                  party={snap.party}
                  playerIndex={b.playerIndex}
                  skillIds={skillIds}
                  usableItemIds={usableItemIds}
                  bindIds={bindIds}
                  inventory={snap.inventory}
                  itemEligible={(id) => game.battleItemHasEffect(id)}
                  onPreview={(index) => game.previewBattle(index)}
                  onChoose={(index) => game.chooseBattle(index)}
                />
              ) : null}
              {terminalReward ? (
                <BattleRewardPanel
                  reward={terminalReward}
                  speed={snap.battleSpeed}
                  saved={snap.progressionSaved}
                  onContinue={() => game.chooseBattle(b.menuIndex)}
                  onRetry={() => game.retryProgressionSave()}
                  onEvolve={b.kind !== "trial" && terminalReward.outcome === "victory"
                    ? (uid) => {
                        game.chooseBattle(b.menuIndex);
                        game.requestEvolution(uid);
                      }
                    : undefined}
                  trapFocus={!recapOpen}
                  historyButton={<button
                    type="button" className="btn-small battle-details-toggle"
                    aria-expanded={recapOpen} aria-controls="battle-recap-panel" aria-label="Battle log"
                    onClick={openRecap}
                  >Battle History</button>}
                />
              ) : recapVisibleInBody ? (
                <div className="battle-recap-wrap">
                  <p className="battle-panel-title">How it ended</p>
                  <ol className="battle-recap" aria-label="How the battle ended">
                    {retainedHistory.map((line, index) => (
                      <li key={`${index}-${line}`}>{line}</li>
                    ))}
                  </ol>
                </div>
              ) : null}
            </div>

            <div className="battle-controls-actions">
              {submenu && touchInput && !forcedSwitch ? (
                <button
                  type="button"
                  className="btn-ghost battle-submenu-details"
                  aria-expanded={detailsPhase === phase}
                  aria-controls="battle-full-details"
                  aria-label={`Details for ${details.title}`}
                  onClick={() => setDetailsPhase(detailsPhase === phase ? null : phase)}
                >
                  Details
                </button>
              ) : null}
              {submenu && touchInput ? (
                <button
                  type="button"
                  className="btn-primary battle-submenu-apply"
                  aria-label={`${phase === "party" ? "Switch to" : phase === "bind" ? "Bind with" : "Use"} ${details.title}`}
                  disabled={details.availability !== "ready"}
                  onClick={() => game.chooseBattle(b.menuIndex)}
                >
                  {phase === "party" ? "Switch" : phase === "bind" ? "Bind" : "Use"}
                </button>
              ) : null}
              {showBack && phase !== "win" && phase !== "lose" ? (
                <button type="button" className="btn-ghost battle-back" onClick={() => game.cancel()}>
                  Back
                </button>
              ) : null}
              {showContinue && !terminalReward ? (
                <button type="button" className="btn-primary battle-continue" onClick={() => game.confirm()}>
                  {phase === "win" ? (b.escaped ? "Leave" : "Continue") : "Wake"}
                </button>
              ) : null}
            </div>
          </section>

          {!terminalReward ? <section className="battle-details-panel" aria-label="Action details" tabIndex={0}>
            <BattleActionDetails details={details} />
            <details className="battle-detail-expansion" key={phase} open={detailsPhase === phase} onToggle={(event) => {
              setDetailsPhase(event.currentTarget.open ? phase : null);
            }}>
              <summary hidden={submenu && touchInput && !forcedSwitch}>Details</summary>
              <div id="battle-full-details" className="battle-detail-expansion-body" tabIndex={0} hidden={detailsPhase !== phase}>
                {detailsPhase === phase ? <BattleActionDetails details={details} /> : null}
              </div>
            </details>
          </section> : null}
        </div>

        {!terminalReward && <BattleFooter
          message={message}
          recapOpen={recapOpen}
          canGoBack={showBack}
          speed={snap.battleSpeed}
          onSpeedChange={(speed: BattleSpeed) => game.setBattleSpeed(speed)}
          onToggleRecap={recapOpen ? () => setRecapOpen(false) : openRecap}
        />}
      </div>

      {recapOpen ? (
        <section
          id="battle-recap-panel"
          className="battle-recap-panel"
          role="dialog"
          aria-modal="true"
          aria-label="Battle log"
          ref={recapRef}
          tabIndex={-1}
        >
          <header className="battle-recap-head">
            <h2>Battle history</h2>
            <button type="button" className="battle-recap-close" onClick={() => setRecapOpen(false)}>
              Close
            </button>
          </header>
          {visibleLog.length ? (
            <ol className="battle-recap" aria-label="Battle history, newest events at the end" tabIndex={0}>
              {visibleLog.map((line, index) => (
                <li key={`${index}-${line}`}>{line}</li>
              ))}
            </ol>
          ) : (
            <p className="battle-submenu-empty">Nothing has happened yet.</p>
          )}
        </section>
      ) : null}
    </div>
  );
}
