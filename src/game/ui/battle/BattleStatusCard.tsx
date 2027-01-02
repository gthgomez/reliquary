import { ELEMENTS, expToNext, MAX_LEVEL, SPECIES } from "../../content.ts";
import type { Beast, Stats } from "../../types.ts";
import { STATUS_NAMES } from "../../systems/status.ts";
import { AffinityIcon } from "../components/ReliquaryPrimitives.tsx";
import { formatCombatNumber } from "../ui-chrome.ts";
import { HeartIcon, ManaIcon } from "./BattleIcons.tsx";

export type BattleStatusCardProps = {
  side: "player" | "foe";
  beast: Beast;
  stats: Stats;
  showExperience?: boolean;
  trainerName?: string;
  intent?: string;
  trialPosition?: string;
  sanctuary?: boolean;
  bound?: boolean;
  compact?: boolean;
  onOpen?: () => void;
};

function PercentBar({
  kind,
  value,
  max,
  label,
}: {
  kind: "hp" | "mp";
  value: number;
  max: number;
  label: string;
}) {
  const pct = max <= 0 ? 0 : Math.max(0, Math.min(100, (value / max) * 100));
  const low = kind === "hp" && max > 0 && value / max <= 0.25;
  return (
    <div
      className={`battle-bar battle-bar-${kind}${low ? " is-low" : ""}`}
      role="meter"
      aria-label={`${label} ${value} of ${max}`}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
    >
      {kind === "hp" && <span className="battle-bar-trail" style={{ width: `${pct}%` }} aria-hidden />}
      <span className="battle-bar-fill" style={{ width: `${pct}%` }} aria-hidden />
    </div>
  );
}

export function BattleStatusCard({ side, beast, stats, showExperience = side === "player", trainerName, intent, trialPosition, sanctuary, bound, compact, onOpen }: BattleStatusCardProps) {
  const showMana = stats.mp > 0;
  const species = SPECIES[beast.speciesId];
  const displayName = side === "foe" ? species?.name ?? beast.nickname : beast.nickname;
  const elements = species?.elements.map((element) => ELEMENTS[element].name).join(" · ");
  const status = beast.status ? STATUS_NAMES[beast.status] : null;
  const low = stats.hp > 0 && beast.hp / stats.hp <= 0.25;
  const nextExp = expToNext(beast.level);
  const percent = Math.max(0, Math.min(100, (beast.exp / Math.max(1, nextExp)) * 100));
  const ownership = bound || side === "player" ? "Your companion" : sanctuary ? "Sanctuary guardian" : trainerName ? `${trainerName}’s companion` : "Wild enemy";
  const shortOwnership = bound || side === "player" ? "Ally" : sanctuary ? "Guardian" : trainerName ? "Foe" : "Wild";
  const label = [
    ownership,
    trialPosition ? `Trial ${trialPosition}` : null,
    `${displayName}, level ${beast.level}`,
    elements,
    `Health ${beast.hp} of ${stats.hp}`,
    showMana ? `Mana ${beast.mp} of ${stats.mp}` : null,
    showExperience && beast.level < MAX_LEVEL ? `EXP ${beast.exp} of ${nextExp} to next level` : null,
    status ? `Status ${status}, ${beast.statusTurns} ${beast.statusTurns === 1 ? "turn" : "turns"} left` : null,
    intent ? `Preparing ${intent}` : null,
  ].filter(Boolean).join(". ");

  if (compact) {
    const Card = onOpen ? "button" : "article";
    const buttonProps = onOpen ? { type: "button" as const, onClick: onOpen, "aria-haspopup": "dialog" as const } : {};
    return (
      <Card {...buttonProps} className={`battle-status-card battle-compact-status battler ${side === "foe" ? "foe" : "me"}${low ? " is-low-health" : ""}`}
        aria-label={onOpen ? `${displayName} details. ${label}` : label}>
        <span className="battle-compact-status-head">
          <strong>{displayName}</strong>
          <span aria-label={`Health ${beast.hp} of ${stats.hp}`}>{formatCombatNumber(beast.hp)}/{formatCombatNumber(stats.hp)}</span>
        </span>
        <span className="battle-compact-health" aria-hidden="true">
          <span style={{ width: `${Math.max(0, Math.min(100, 100 * beast.hp / Math.max(1, stats.hp)))}%` }} />
        </span>
        <span className="battle-compact-status-meta">
          <span>Lv {beast.level}</span>
          {side === "player" && showMana && <span>MP {formatCombatNumber(beast.mp)}/{formatCombatNumber(stats.mp)}</span>}
          {side === "foe" && intent && <span className="battle-compact-intent">Preparing {intent}</span>}
          {status && <span className="battle-compact-condition">{status} · {beast.statusTurns} left</span>}
        </span>
      </Card>
    );
  }

  return (
    <article className={`battle-status-card battler ${side === "foe" ? "foe" : "me"}${low ? " is-low-health" : ""}`} aria-label={label}>
      <div className="battle-status-body">
        <header className="battle-status-head">
          <h2 className="battle-status-name" title={displayName}>{displayName}</h2>
          <span className="battle-status-level">Lv {beast.level}</span>
        </header>
        <span className="battle-status-elements" data-trial={trialPosition}>
          <span className="battle-owner-long">{trialPosition ? `Trial ${trialPosition}` : ownership}</span><span className="battle-owner-short">{trialPosition ?? shortOwnership}</span>
          {species?.elements.map((element) => (
            <span key={element} className="battle-affinity"><AffinityIcon element={element} /> {ELEMENTS[element].name}</span>
          ))}
        </span>
        <div className="battle-status-rows">
          <div className="battle-stat-row">
            <span className="battle-stat-icon hp" aria-hidden><HeartIcon size={17} /></span>
            <span className="battle-stat-label">HP</span>
            <PercentBar kind="hp" value={beast.hp} max={stats.hp} label="Health" />
            <span className="battle-stat-numbers">{formatCombatNumber(beast.hp)}<span className="battle-stat-divider" aria-hidden>/</span>{formatCombatNumber(stats.hp)}</span>
          </div>
          {showMana ? (
            <div className="battle-stat-row">
              <span className="battle-stat-icon mp" aria-hidden><ManaIcon size={17} /></span>
              <span className="battle-stat-label">MP</span>
              <PercentBar kind="mp" value={beast.mp} max={stats.mp} label="Mana" />
              <span className="battle-stat-numbers">{formatCombatNumber(beast.mp)}<span className="battle-stat-divider" aria-hidden>/</span>{formatCombatNumber(stats.mp)}</span>
            </div>
          ) : null}
        </div>
        {showExperience && beast.level < MAX_LEVEL ? (
          <div className="battle-status-exp" aria-label={`EXP ${beast.exp} of ${nextExp} to next level`}>
            <span className="battle-stat-label">EXP</span>
            <div className="battle-bar battle-bar-exp" role="meter" aria-valuemin={0} aria-valuemax={nextExp} aria-valuenow={Math.min(nextExp, beast.exp)} aria-label="Experience">
              <span className="battle-bar-fill" style={{ width: `${percent}%` }} aria-hidden />
            </div>
            <span className="battle-stat-numbers">
              <span className="battle-exp-count">{beast.exp}<span className="battle-stat-divider" aria-hidden>/</span>{nextExp}</span>
              <span className="battle-exp-percent" aria-hidden>{Math.floor(percent)}%</span>
            </span>
          </div>
        ) : null}
        {intent ? <span className="battle-status-chip battle-intent">Preparing {intent}</span> : null}
        {status ? <span className="battle-status-chip">{status} · {beast.statusTurns} left</span> : null}
      </div>
    </article>
  );
}
