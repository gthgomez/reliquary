import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { expToNext, ITEMS, MAX_LEVEL, SKILLS, SPECIES, STAT_KEYS } from "../../content.ts";
import { recoverySummary } from "../../systems/combat-events.ts";
import type { BattleReward, BattleSpeed, ExperienceAward, LevelGrowth, Stats } from "../../types.ts";
import { ItemPicture } from "../components/Illustration.tsx";
import { PortraitCrest } from "../components/ReliquaryPrimitives.tsx";
import { useOverlayFocusTrap } from "../useOverlayFocusTrap.ts";
import "./progression.css";

export function StatGrowth({ before, after }: { before: Stats; after: Stats }) {
  return (
    <dl className="rq-growth-stats" aria-label="Attribute growth">
      {STAT_KEYS.map((key) => {
        const delta = after[key] - before[key];
        return <div key={key}>
          <dt>{key.toUpperCase()}</dt>
          <dd>{before[key]} → {after[key]} <strong>({delta >= 0 ? "+" : ""}{delta})</strong></dd>
        </div>;
      })}
    </dl>
  );
}

function LevelDetail({ level }: { level: LevelGrowth }) {
  return <div>
    <p>Level {level.previousLevel} → {level.newLevel}</p>
    <StatGrowth before={level.beforeStats} after={level.afterStats} />
  </div>;
}

function ExperienceRow({ award, speed, onEvolve }: {
  award: ExperienceAward;
  speed: BattleSpeed;
  onEvolve?: () => void;
}) {
  const [frame, setFrame] = useState(0);
  const readyId = useId();
  const last = award.levels.length * 2 + 1;
  const final = frame >= last || speed === "instant";

  useEffect(() => {
    if (speed === "instant" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (frame >= last) return;
    const timer = window.setTimeout(() => setFrame((value) => value + 1), speed === "fast" ? 100 : 240);
    return () => window.clearTimeout(timer);
  }, [frame, last, speed]);

  const growth = award.levels[Math.floor(frame / 2)];
  const animating = !final && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const level = animating ? growth?.previousLevel ?? award.level : award.level;
  const threshold = expToNext(level);
  const exp = animating
    ? growth ? (frame % 2 === 1 ? threshold : growth.previousExp) : (award.levels.length ? 0 : award.previousExp)
    : award.exp;
  const first = award.levels[0];
  const lastGrowth = award.levels.at(-1);

  return (
    <li className="rq-exp-reward">
      <div className="rq-exp-reward-row">
        <PortraitCrest speciesId={award.speciesId} alt="" size="sm" />
        <div className="rq-exp-reward-info">
          <div className="rq-exp-reward-name"><strong>{award.nickname} <small>Lv {award.level}</small></strong>{award.amount > 0 && <strong>+{award.amount} EXP</strong>}</div>
          <div className="rq-exp-meter" role="progressbar" aria-label={`${award.nickname} EXP`}
            aria-valuemax={level === MAX_LEVEL ? 1 : threshold} aria-valuenow={level === MAX_LEVEL ? 1 : exp}
            aria-valuetext={level === MAX_LEVEL ? "Maximum level" : `Level ${level}, ${exp} of ${threshold} EXP`}>
            <span style={{ width: `${level === MAX_LEVEL ? 100 : Math.min(100, exp / threshold * 100)}%` }} />
          </div>
          <small>{award.level === MAX_LEVEL ? "Maximum level" : `${award.exp} / ${expToNext(award.level)} EXP · ${expToNext(award.level) - award.exp} to next level`}</small>
          {award.recovery && <p className="rq-progression-highlight"><small>{recoverySummary(award)}</small></p>}
        </div>
      </div>
      {first && lastGrowth && (
        <div className="rq-level-reward">
          <strong>Level {first.previousLevel} → {lastGrowth.newLevel}</strong>
          <StatGrowth before={first.beforeStats} after={lastGrowth.afterStats} />
          {award.levels.length > 1 && <details>
            <summary>Growth by level</summary>
            {award.levels.map((level) => <LevelDetail key={level.newLevel} level={level} />)}
          </details>}
        </div>
      )}
      {award.learnedSkills.length > 0 && <p className="rq-progression-highlight">Learned {award.learnedSkills.map((id) => SKILLS[id]?.name ?? id).join(", ")}</p>}
      {award.evolutionReady && <div className="rq-reward-ready">
        <strong id={readyId}>{onEvolve ? <><bdi>{award.nickname}</bdi> is ready to evolve.</> : "Evolution Ready"}</strong>
        {onEvolve && <button type="button" className="btn-small" aria-describedby={readyId} onClick={onEvolve}>Evolve now</button>}
      </div>}
    </li>
  );
}

export function ProgressionSaveStatus({ saved, readOnly = false, conflict = false, sessionOnly = false, onRetry, onExport, onContinueSessionOnly }: {
  saved: boolean;
  readOnly?: boolean;
  conflict?: boolean;
  sessionOnly?: boolean;
  onRetry: () => void;
  onExport?: () => void;
  onContinueSessionOnly?: () => void;
}) {
  if (saved) return null;
  return <div className="rq-progression-save" role="alert">
    <span>{sessionOnly ? "Playing for this session. Export a recovery file before closing."
      : conflict ? "Another journey changed this slot. Its save has been preserved."
      : readOnly
      ? "This tab is read-only. Progress and research belong to this session only."
      : "Progress and research could not be saved."}</span>
    {!readOnly && !sessionOnly && <button type="button" className="btn-small" onClick={onRetry}>Retry save</button>}
    {onExport && <button type="button" className="btn-small" onClick={onExport}>Export recovery</button>}
    {!sessionOnly && onContinueSessionOnly && <button type="button" className="btn-small" onClick={onContinueSessionOnly}>
      {readOnly ? "Only for this session" : "Continue for this session"}
    </button>}
  </div>;
}

export function BattleRewardPanel({ reward, speed, saved, readOnly, conflict, sessionOnly, onContinue, onRetry, onExport, onContinueSessionOnly, historyButton, onEvolve, trapFocus = true, compact = false }: {
  reward: BattleReward;
  speed: BattleSpeed;
  saved: boolean;
  readOnly?: boolean;
  conflict?: boolean;
  sessionOnly?: boolean;
  onContinue: () => void;
  onRetry: () => void;
  onExport?: () => void;
  onContinueSessionOnly?: () => void;
  historyButton?: ReactNode;
  trapFocus?: boolean;
  compact?: boolean;
  onEvolve?: (uid: string) => void;
}) {
  const panelRef = useRef<HTMLElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const evolutionId = useId();
  useOverlayFocusTrap(panelRef, trapFocus);
  const awaitingRecovery = !saved && !sessionOnly && Boolean(onContinueSessionOnly);
  useEffect(() => {
    const target = awaitingRecovery ? panelRef.current?.querySelector<HTMLElement>(".rq-progression-save button") : continueRef.current;
    target?.focus({ preventScroll: true });
  }, [awaitingRecovery]);
  const title = reward.outcome === "bound" ? "Pact kept" : reward.outcome === "training" ? "Training" : "Victory";
  const opponent = reward.opponent?.nickname;
  const eligible = onEvolve && !awaitingRecovery ? reward.experience.filter((award) => award.evolutionReady) : [];
  const immediateEvolution = eligible.length === 1 ? eligible[0] : null;
  return <section ref={panelRef} className="rq-progression-panel" aria-label={title} data-speed={speed}>
    <div className="rq-progression-body" tabIndex={compact ? 0 : undefined}
      role={compact ? "group" : undefined} aria-label={compact ? "Rewards" : undefined}
      onKeyDown={compact ? (event) => {
        if (event.key !== "Escape" && event.key.toLowerCase() !== "h") event.stopPropagation();
      } : undefined}>
      <header><h2>{title}</h2>
        {opponent && <p>{reward.outcome === "bound" ? `${opponent} joined you.` : `The opposing ${opponent} was defeated.`}</p>}
        <div className="rq-reward-loot">
          {reward.gold > 0 && <strong><ItemPicture id="gold" />{reward.gold} Crowns</strong>}
          {Object.entries(reward.items).map(([id, qty]) => <span key={id}><ItemPicture id={id} />{qty} × {ITEMS[id]?.name ?? id}</span>)}
          {compact ? null : historyButton}
        </div>
      </header>
      <ul className="rq-reward-experience">
        {reward.experience.map((award) => <ExperienceRow key={award.uid} award={award} speed={speed} onEvolve={eligible.length > 1 && onEvolve ? () => onEvolve(award.uid) : undefined} />)}
      </ul>
      {reward.discoveries.length > 0 && <p className="rq-progression-highlight">Reliquary entry unlocked for {reward.discoveries.map((id) => SPECIES[id]?.name ?? id).join(", ")}</p>}
      <ProgressionSaveStatus
        saved={saved}
        readOnly={readOnly}
        conflict={conflict}
        sessionOnly={sessionOnly}
        onRetry={onRetry}
        onExport={onExport}
        onContinueSessionOnly={onContinueSessionOnly}
      />
    </div>
    <footer className="rq-progression-actions">
      {compact ? historyButton : null}
      {immediateEvolution && <>
        <strong className="rq-evolution-choice" id={evolutionId}>Evolve <bdi>{immediateEvolution.nickname}</bdi>?</strong>
        <button type="button" className="btn-primary" aria-describedby={evolutionId}
          onClick={() => onEvolve?.(immediateEvolution.uid)}>Evolve now</button>
      </>}
      <button ref={continueRef} className={eligible.length ? "btn-small battle-continue" : "btn-primary battle-continue"}
        type="button" aria-describedby={immediateEvolution ? evolutionId : undefined} disabled={awaitingRecovery} onClick={onContinue}>
        {eligible.length ? "Evolve later" : "Continue"}
      </button>
    </footer>
  </section>;
}
