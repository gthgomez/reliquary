import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { isElderhallCandidateBuild } from "../../build-flags.ts";
import { currentStats } from "../../content.ts";
import { FIXED_ENCOUNTERS } from "../../encounters.ts";
import type { ReliquaryGame } from "../../engine.ts";
import type { BattleSpeed, BattleState, Snapshot } from "../../types.ts";
import { BATTLE_SIGILS } from "../../world/encounters.ts";
import type { BattleCommand } from "../../world/encounters.ts";
import { BattleActionDetails } from "./BattleActionDetails.tsx";
import { BattleActionGrid } from "./BattleActionGrid.tsx";
import { BattleCompactCommands } from "./BattleCompactCommands.tsx";
import { BattleFooter } from "./BattleFooter.tsx";
import { BattleStatusCard } from "./BattleStatusCard.tsx";
import { BattleSubmenu } from "./BattleSubmenu.tsx";
import {
  battleCommandSlots,
  commandForEngineIndex,
  firstAvailableCommand,
  nextBattleCommand,
} from "./battle-commands.ts";
import { resolveBattleActionDetails, type ActionDetailMeta, type ActionDetails } from "./battle-action-details.ts";
import { battlePanelHeading } from "../battle-chrome.ts";
import { BattleActivityStatus } from "../AppStatus.tsx";
import { BattleRewardPanel, ProgressionSaveStatus } from "../progression/BattleRewardPanel.tsx";
import { useOverlayFocusTrap } from "../useOverlayFocusTrap.ts";
import { commandCue, fieldLesson } from "./battle-tactics.ts";
import "./battle.css";

type ReadingView = "history" | "details" | "player" | "foe";

const SUBMENU_PHASES = new Set<BattleState["phase"]>(["skills", "items", "party", "bind"]);
const RESOLVING_PHASES = new Set<BattleState["phase"]>(["anim", "catch", "intro"]);
const COMMAND_FACTS = ["Type", "Element", "Matchup", "Techniques", "Usable", "Sigils", "Reaction on hit"];
const SUBMENU_FACTS = ["Power", "Matchup", "Chance", "Restores", "Clears", "Revives", "Reaction on hit", "Tactic", "Pass Ward", "Follow-up"];

function selectionFact({ label, value }: ActionDetailMeta): string {
  switch (label) {
    case "Reaction on hit": return `${value.split(" · ")[0]} on hit`;
    case "Chance": return `${value} bind chance`;
    case "Type":
    case "Element": return value;
    case "Matchup": return value === "Unknown" ? "Matchup unknown" : value.split(" · ")[0];
    default: return `${label} ${value}`;
  }
}

function BattleSelection({ details, submenu, cue }: { details: ActionDetails; submenu: boolean; cue?: ReturnType<typeof commandCue> }) {
  const labels = submenu ? SUBMENU_FACTS : COMMAND_FACTS;
  const facts = details.meta.filter(({ label, value }) => value !== "—" && labels.includes(label));
  return (
    <div className="battle-selection" role="group" aria-label="Selected action" tabIndex={0}
      onKeyDown={event => {
        // Native keys scroll the summary. Confirmation belongs to an action button.
        if (!["h", "escape"].includes(event.key.toLowerCase())) event.stopPropagation();
      }}>
      <strong className="battle-selection-title">{details.title}</strong>
      {facts.map((fact) => (
        <span key={fact.label} data-fact={fact.label} title={fact.label === "Reaction on hit" ? fact.value : undefined}>
          {selectionFact(fact)}
        </span>
      ))}
      {details.availability !== "ready" ? <span className="battle-selection-note">{details.note ?? details.description}</span> : null}
      {cue?.brief && !submenu && details.availability === "ready" ? <span className="battle-selection-tactic">{cue.brief}</span> : null}
    </div>
  );
}

export function BattleHud({ game, snap }: { game: ReliquaryGame; snap: Snapshot }) {
  const b = snap.battle;
  const me = b ? snap.party[b.playerIndex] ?? null : null;
  const foe = b?.foes[b.foeIndex];
  const compact = isElderhallCandidateBuild() && game.mapId === "briar_road" &&
    b?.kind === "wild" && snap.party.some(companion => companion.speciesId === "emberkit") &&
    foe?.speciesId === "gutterrat";
  const [moreOpen, setMoreOpen] = useState(false);
  const returnMoreFocus = useRef(false);
  const more = compact && moreOpen;
  const skillIds = game.battleSkillIds();
  const slots = useMemo(
    () => (b ? battleCommandSlots(b) : []),
    // Commands only change when encounter permissions change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [b?.canBind, b?.canFlee],
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  const readingRef = useRef<HTMLElement>(null);
  const fleeRef = useRef<HTMLElement>(null);
  const readingReturnRef = useRef<HTMLElement | null>(null);
  const fleeReturnRef = useRef<HTMLElement | null>(null);
  const [focusCommand, setFocusCommand] = useState<BattleCommand>(
    () => firstAvailableCommand(slots) ?? "Strike",
  );
  const [reading, setReading] = useState<ReadingView | null>(null);
  const [touchInput, setTouchInput] = useState(false);
  const recapOpen = reading === "history";
  const fleeConfirm = snap.battleFleeConfirm;
  useOverlayFocusTrap(readingRef, reading !== null);
  useOverlayFocusTrap(fleeRef, fleeConfirm);

  useEffect(() => {
    if (fleeConfirm) {
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.closest(".battle-controls")) fleeReturnRef.current = active;
      fleeRef.current?.querySelector<HTMLButtonElement>(".battle-flee-stay")?.focus({ preventScroll: true });
      return;
    }
    const target = fleeReturnRef.current;
    fleeReturnRef.current = null;
    if (target?.isConnected && !target.matches(":disabled")) target.focus({ preventScroll: true });
  }, [fleeConfirm]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const status = statusRef.current;
    const controls = controlsRef.current;
    if (!root || !status || !controls) return;
    let commandTop: number | null = null;
    let dockLeft: number | null = null;
    const measure = () => {
      const frame = root.getBoundingClientRect();
      if (frame.height <= 0 || frame.width <= 0) return;
      const bottom = status.getBoundingClientRect().bottom;
      // The wide dock is beside the player's feet. Keep its measured bounds
      // during a cinematic or result so the caption never moves the arena.
      const phase = controls.dataset.battlePhase as BattleState["phase"];
      if (phase === "command" || SUBMENU_PHASES.has(phase)) {
        const dock = controls.getBoundingClientRect();
        commandTop = (dock.top - frame.top) / frame.height;
        dockLeft = (dock.left - frame.left) / frame.width;
      }
      game.setBattleHudBounds((bottom - frame.top) / frame.height, commandTop, dockLeft);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    observer.observe(status);
    observer.observe(controls);
    return () => {
      observer.disconnect();
      game.setBattleHudBounds(null, null, null);
    };
  }, [game]);

  useEffect(() => {
    const coarse = typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
    setTouchInput(coarse || (typeof navigator !== "undefined" && navigator.maxTouchPoints > 0));
  }, []);

  useEffect(() => {
    if (!reading) {
      const target = readingReturnRef.current;
      readingReturnRef.current = null;
      if (target?.isConnected && !target.matches(":disabled")) target.focus({ preventScroll: true });
      return;
    }
    const panel = readingRef.current;
    const target = panel?.querySelector<HTMLElement>(".battle-reading-body") ?? panel;
    if (reading === "history" && target) target.scrollTop = target.scrollHeight;
    target?.focus({ preventScroll: true });
  }, [reading]);

  useEffect(() => {
    if (!reading) return;
    const protectReadingFocus = (event: KeyboardEvent) => {
      const panel = readingRef.current;
      if (!panel || (event.target instanceof Node && panel.contains(event.target))) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.key === "Escape") setReading(null);
      else panel.querySelector<HTMLElement>(".battle-reading-body")?.focus({ preventScroll: true });
    };
    document.addEventListener("keydown", protectReadingFocus, true);
    return () => document.removeEventListener("keydown", protectReadingFocus, true);
  }, [reading]);

  const openReading = useCallback((view: ReadingView) => {
    if (document.activeElement instanceof HTMLElement) readingReturnRef.current = document.activeElement;
    setReading(view);
  }, []);
  const openRecap = useCallback(() => openReading("history"), [openReading]);

  const phase = b?.phase ?? "command";
  const submenu = SUBMENU_PHASES.has(phase);
  const commandPhase = phase === "command";
  const openPlayer = useCallback(() => openReading("player"), [openReading]);
  const openFoe = useCallback(() => openReading("foe"), [openReading]);
  const toggleMore = useCallback(() => {
    returnMoreFocus.current = true;
    setMoreOpen(open => !open);
  }, []);
  const resolving = RESOLVING_PHASES.has(phase);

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
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || root.querySelector(".battle-reading-panel") || root.querySelector(".battle-flee-confirm")) return;
    if (returnMoreFocus.current) {
      returnMoreFocus.current = false;
      root.querySelector<HTMLElement>("[data-compact-more]")?.focus({ preventScroll: true });
      return;
    }
    const active = document.activeElement;
    const ownsFocus = !active || active === document.body || root.contains(active);
    if (!ownsFocus) return;
    const selector = b && b.phase === "intro" && compact
      ? "[data-skip-entry]"
      : b && b.phase === "command"
      ? compact && more ? "[data-compact-more]" : `[data-command="${focusCommand}"]`
      : b && SUBMENU_PHASES.has(b.phase)
        ? `[data-battle-row="${b.menuIndex}"]`
        : b && (b.phase === "win" || b.phase === "lose")
          ? ".battle-continue"
          : null;
    if (!selector) return;
    const target = root.querySelector<HTMLElement>(selector) ??
      (compact && b?.phase === "command" ? root.querySelector<HTMLElement>('[data-command="Strike"]') : null);
    if (!target) return;
    target.focus({ preventScroll: true });
    if (b && (b.phase === "command" || SUBMENU_PHASES.has(b.phase))) {
      // A compact dock may need to reveal a focused command or companion.
      target.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [b?.phase, b?.menuIndex, focusCommand, compact, more]); // eslint-disable-line react-hooks/exhaustive-deps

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
    if (compact && b.phase === "intro" && ["z", "escape"].includes(key)) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) game.skipBattleMotion();
      return;
    }
    if (key === "z" && compact && event.target instanceof HTMLButtonElement &&
        event.target.classList.contains("battle-compact-status")) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) event.target.click();
      return;
    }
    if (reading) {
      // The reading pane owns input. Native arrow/page keys may scroll it.
      event.stopPropagation();
      if (key === "escape" || (key === "h" && reading === "history")) {
        event.preventDefault();
        setReading(null);
      }
      return;
    }
    if (key === "z" && event.target instanceof HTMLButtonElement &&
        (b.phase === "lose" || b.phase === "win" || (SUBMENU_PHASES.has(b.phase) && !event.target.hasAttribute("data-battle-row")))) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) event.target.click();
      return;
    }
    if (b.phase === "lose" && event.target instanceof HTMLElement &&
        event.target.classList.contains("battle-controls-body") && ["arrowdown", "arrowup", "pageup", "pagedown"].includes(key)) {
      event.stopPropagation();
      return;
    }
    if (event.target instanceof HTMLSelectElement && key !== "escape") {
      event.stopPropagation();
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
        if (compact) return;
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
  }, [b, compact, focusCommand, game, moveList, openRecap, reading, selectCommand, slots]);

  if (!b) return null;

  const meStats = me ? currentStats(me) : null;
  const foeStats = foe ? currentStats(foe) : null;
  const message = b.log[b.log.length - 1] ?? "Choose an action.";
  // `history` is the durable, ordered battle record. Keep recap as a
  // compatibility fallback for old snapshots and callers during migration.
  const battleHistory = (b as BattleState & { history?: string[] }).history;
  const retainedHistory = battleHistory && battleHistory.length > 0 ? battleHistory : b.recap;
  const visibleLog = retainedHistory.length > 0 ? retainedHistory : b.log;

  const usableItemIds = game.usableItems();
  const bindIds = BATTLE_SIGILS.filter((id) => (snap.inventory[id] ?? 0) > 0);
  const intent = (commandPhase || submenu) ? game.battleFoeIntent() : undefined;
  const cue = commandCue({
    battle: b, party: snap.party, intent, skillIds, sigilId: bindIds[0],
    chance: b.canBind && commandPhase && bindIds.length ? game.battleBindChance(bindIds[0]!) : null,
  });
  const lesson = fieldLesson(b, snap.party, cue);
  const details = resolveBattleActionDetails({
        phase,
        intent,
        command: focusCommand,
        canBind: b.canBind,
        canFlee: b.canFlee,
        playerIndex: b.playerIndex,
        party: snap.party,
        inventory: snap.inventory,
        skillIds,
        foe,
        strikeMatchup: game.battleStrikeMatchup(),
        skillMatchup: (id) => game.battleSkillMatchup(id),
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
  const routineReward = snap.progressionSaved && terminalReward != null &&
    terminalReward.experience.every((award) => !award.levels.length && !award.evolutionReady && !award.learnedSkills.length);
  const panelHeading = submenu ? battlePanelHeading(phase) : null;
  const recovery = phase === "lose" && !b.wakeApplied ? game.defeatRecovery() : null;
  const shrine = recovery && game.canWakeAtShrine();
  const cost = recovery?.crownsLost ? `You lose ${recovery.crownsLost} ${recovery.crownsLost === 1 ? "crown" : "crowns"}.` : "You keep all your crowns.";
  const settled = phase === "win" || Boolean(b.wakeApplied);
  const readingDetails = reading === "details";
  const readingStatus = reading === "player" || reading === "foe" ? reading : null;
  const expandedReading = reading !== null;
  const canReadStatus = compact && (commandPhase || submenu);
  const playerStatus = me && meStats ? { side: "player" as const, beast: me, stats: meStats } : null;
  const foeStatus = foe && foeStats ? {
    side: "foe" as const, beast: foe, stats: foeStats, intent: intent?.name,
    bound: terminalReward?.outcome === "bound", trainerName: b.trainerName,
    sanctuary: Boolean(b.encounterId && FIXED_ENCOUNTERS[b.encounterId]?.uniqueBinding),
    trialPosition: b.kind === "trial" ? `${b.foeIndex + 1}/${b.foes.length}` : undefined,
  } : null;
  const readingBeast = readingStatus === "player" ? playerStatus : foeStatus;
  const statusTitle = readingBeast?.side === "player" ? me?.nickname : "Gutterrat";
  const showEntry = compact && phase === "intro";

  return (
    <div className={`battle-ui battle-hud${touchInput ? " is-touch" : ""}`} ref={rootRef} data-speed={snap.battleSpeed} onKeyDown={onKeyDown}>
      <div className="battle-status-zone" data-compact-status={compact || undefined}
        data-hidden-entry={showEntry || undefined} inert={expandedReading || fleeConfirm || showEntry} ref={statusRef}>
        {!showEntry && playerStatus ? <BattleStatusCard key={me?.uid} {...playerStatus} compact={compact} onOpen={canReadStatus ? openPlayer : undefined} /> : null}
        {!showEntry && foeStatus ? <BattleStatusCard key={foe?.uid} {...foeStatus} compact={compact} onOpen={canReadStatus ? openFoe : undefined} /> : null}
        <BattleActivityStatus snap={snap} />
      </div>

      <div className="battle-controls" ref={controlsRef} data-battle-phase={b.phase} data-outcome={terminalReward?.outcome} inert={expandedReading || fleeConfirm}
        data-compact-commands={compact && commandPhase || undefined}
        data-entry={showEntry || undefined}
        data-resolving={resolving || undefined}
        data-routine-reward={routineReward ? "true" : undefined}>
        <div hidden={resolving} className={`battle-dock-main${terminalReward ? " is-terminal" : ""}`}>
          <section className="battle-command-panel" aria-label="Battle actions">
            {(commandPhase && !compact) || submenu ? <BattleSelection details={details} submenu={submenu} cue={cue} /> : null}
            <div className="battle-controls-body" tabIndex={recovery ? 0 : undefined}>
              {panelHeading ? <p className="battle-panel-title">{panelHeading}</p> : null}
              {commandPhase && compact ? (
                <BattleCompactCommands more={more} slots={slots} cue={cue} toggleMore={toggleMore}
                  activate={(id) => {
                    if (id !== "Flee") setMoreOpen(false);
                    game.chooseBattleCommand(id);
                  }}>
                  {more && <>
                    <button type="button" className="battle-compact-button" aria-label="Battle log"
                      aria-haspopup="dialog" onClick={openRecap}>Log</button>
                    <label className="battle-compact-speed">
                      <span className="sr-only">Battle animation speed</span>
                      <select value={snap.battleSpeed} onChange={(event) => game.setBattleSpeed(event.target.value as BattleSpeed)}>
                        <option value="normal">Normal</option>
                        <option value="fast">Fast</option>
                        <option value="instant">Instant</option>
                      </select>
                    </label>
                  </>}
                </BattleCompactCommands>
              ) : commandPhase ? (
                <BattleActionGrid
                  slots={slots}
                  selected={focusCommand}
                  cue={cue}
                  onFocusCommand={(command) => selectCommand(command, false)}
                  onActivateCommand={(command) => game.chooseBattleCommand(command)}
                />
              ) : null}
              {submenu ? (
                <BattleSubmenu
                  phase={phase}
                  menuIndex={b.menuIndex}
                  party={snap.party}
                  playerIndex={b.playerIndex}
                  skillIds={skillIds}
                  skillCue={cue?.command === "Skill" ? cue : undefined}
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
                  readOnly={!game.canWriteSave}
                  conflict={snap.saveIssue === "conflict"}
                  sessionOnly={snap.saveSessionOnly}
                  compact={routineReward}
                  onContinue={() => game.chooseBattle(b.menuIndex)}
                  onRetry={() => game.retryProgressionSave()}
                  onExport={() => game.exportRecovery()}
                  onContinueSessionOnly={() => game.continueSessionOnly()}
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
              ) : showContinue ? (
                <div className="battle-outcome">
                  <h2>{b.wakeApplied ? `Awake in ${snap.mapName}` : recovery ? "Defeat" : b.escaped ? "Escaped" : "Victory"}</h2>
                  <p aria-live="polite">{shrine ? cost : b.wakeApplied ? "Your party has recovered." : message}</p>
                  {recovery ? (
                    <p>{shrine ? "Choose where to wake." : `Return to ${recovery.name}.`} Your party regains full HP and MP, and conditions clear.{" "}
                      {!shrine && cost}</p>
                  ) : null}
                  {recovery && lesson && <p className="battle-lesson">{lesson}</p>}
                  {settled && <ProgressionSaveStatus saved={snap.progressionSaved} readOnly={!game.canWriteSave}
                    conflict={snap.saveIssue === "conflict"} sessionOnly={snap.saveSessionOnly}
                    onRetry={() => game.retryProgressionSave()} onExport={() => game.exportRecovery()}
                    onContinueSessionOnly={() => game.continueSessionOnly()} />}
                </div>
              ) : null}
            </div>

            <div className={shrine ? "battle-controls-actions wake-choices" : "battle-controls-actions"}>
              {submenu ? (
                <button
                  type="button"
                  className="btn-ghost battle-submenu-details"
                  aria-expanded={readingDetails}
                  aria-controls="battle-details-dialog"
                  aria-label={`Details for ${details.title}`}
                  onClick={() => openReading("details")}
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
              {showBack ? (
                <button type="button" className="btn-ghost battle-back" onClick={() => game.cancel()}>
                  Back
                </button>
              ) : null}
              {showContinue && !terminalReward ? (
                <>
                  <button type="button" className="btn-ghost battle-details-toggle" aria-expanded={recapOpen} aria-controls="battle-recap-panel" aria-label="Battle log" onClick={openRecap}>{shrine ? "Log" : "Battle history"}</button>
                  {shrine && <button type="button" className="btn-ghost" aria-label="Wake in Thornkeep" onClick={() => game.wakeAtShrine()}>Thornkeep</button>}
                  <button type="button" className="btn-primary battle-continue"
                    aria-label={shrine ? "Wake in Elderhall" : undefined}
                    disabled={settled && !snap.progressionSaved && !snap.saveSessionOnly} onClick={() => game.confirm()}>
                    {recovery ? shrine ? recovery.name : `Wake in ${recovery.name}` : b.escaped ? "Leave" : "Continue"}
                  </button>
                </>
              ) : null}
            </div>
          </section>
        </div>

        {showEntry && <button type="button" className="battle-details-toggle battle-skip"
          data-skip-entry aria-label="Skip introduction" onClick={() => game.skipBattleMotion()}>Skip</button>}
        {compact && commandPhase && !more && (
          <p className="battle-compact-feedback" role="status">{message}</p>
        )}
        {!showEntry && !showContinue && !(compact && commandPhase) && <BattleFooter
          message={message}
          recapOpen={recapOpen}
          canGoBack={showBack}
          speed={snap.battleSpeed}
          onSpeedChange={(speed: BattleSpeed) => game.setBattleSpeed(speed)}
          onSkip={phase === "anim" || phase === "catch" ? () => game.skipBattleMotion() : undefined}
          onToggleRecap={openRecap}
        />}
      </div>

      {expandedReading ? <div className="battle-reading-scrim" aria-hidden="true" onPointerDown={(event) => event.preventDefault()} /> : null}
      {expandedReading ? (
        <section
          id={recapOpen ? "battle-recap-panel" : readingStatus ? "battle-status-details" : "battle-details-dialog"}
          className="battle-reading-panel"
          role="dialog"
          aria-modal="true"
          aria-label={recapOpen ? "Battle log" : readingStatus ? `${statusTitle} details` : `Details for ${details.title}`}
          ref={readingRef}
          tabIndex={-1}
        >
          <header className="battle-recap-head">
            <h2>{recapOpen ? "Battle history" : readingStatus ? "Combatant details" : "Action details"}</h2>
            <button type="button" className="battle-recap-close" onClick={() => setReading(null)}>
              Close
            </button>
          </header>
          {readingStatus && readingBeast ? (
            <div className="battle-reading-body battle-reading-status" tabIndex={0}>
              <BattleStatusCard {...readingBeast} />
            </div>
          ) : readingDetails ? (
            <div className="battle-reading-body" tabIndex={0}><BattleActionDetails details={details} /></div>
          ) : visibleLog.length ? (
            <div className="battle-reading-body" tabIndex={0}>
              <ol className="battle-recap" aria-label="Battle history, newest events at the end">
                {visibleLog.map((line, index) => (
                  <li key={`${index}-${line}`}>{line}</li>
                ))}
              </ol>
              {lesson && <p className="battle-lesson">{lesson}</p>}
            </div>
          ) : (
            <p className="battle-submenu-empty">Nothing has happened yet.</p>
          )}
        </section>
      ) : null}
      {fleeConfirm ? (
        <>
          <div className="battle-flee-scrim" aria-hidden="true" onPointerDown={(event) => event.preventDefault()} />
          <section
            className="battle-flee-confirm"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="battle-flee-title"
            aria-describedby="battle-flee-copy"
            ref={fleeRef}
            tabIndex={-1}
          >
            <h2 id="battle-flee-title">Leave this battle?</h2>
            <p id="battle-flee-copy">
              Fleeing can fail. If it does, the foe still gets its turn.
            </p>
            <div className="battle-flee-actions">
              <button type="button" className="btn-primary battle-flee-stay" onClick={() => game.cancel()}>
                Stay
              </button>
              <button type="button" className="btn-ghost battle-flee-leave" onClick={() => game.confirmBattleFlee()}>
                Leave battle
              </button>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
