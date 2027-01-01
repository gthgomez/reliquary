import { natureOf, sharedMemories } from "../../world/pact-companion.ts";
import { familyKeys } from "../../render/pose-art.ts";
import { isElderhallCandidateBuild } from "../../build-flags.ts";
import { PaintedPose } from "./PaintedPose.tsx";
import "./companion-story.css";
import type { ReactNode, RefObject } from "react";
import { useState } from "react";
import { MenuActivityStatus } from "../AppStatus";
import { OverlayPanel } from "../OverlayPanel";
import {
  calcStats,
  companionStatBreakdown,
  currentStats,
  ELEMENTS,
  ELEMENT_LIST,
  expToNext,
  MAX_LEVEL,
  PRACTICE_COST,
  PRACTICE_LORE,
  SKILLS,
  SPECIES,
  TEMPERAMENTS,
} from "../../content";
import { CLASSIFICATIONS, RARITIES } from "../../creature-classification.ts";
import type { ReliquaryGame } from "../../engine";
import {
  describeMorphology,
  formatSizeCm,
  formatWeightKg,
  morphologyStatMultipliers,
} from "../../systems/morphology";
import {
  analyzeEvolutionGraph,
  CATEGORY_LABELS,
} from "../../systems/species-progression";
import { evolutionTarget, knownSkillIds } from "../../systems/progression";
import { STATUS_NAMES } from "../../systems/status";
import {
  ASCENSION_PATHS, ASCENSION_REQUIREMENTS, bondAccuracyBonus, bondPowerBonus, canAscend,
  skillMasteryAccuracyBonus, skillMasteryPowerBonus, TRAINING_ATTRIBUTES, TRAINING_MARKS_PER_POINT, type AscensionPath,
} from "../../systems/companion-development";
import type { Beast, ElementId, Snapshot, Stats } from "../../types";
import type { DevelopedBeast } from "../../systems/companion-development";
import { formatCombatNumber } from "../ui-chrome";
import { companionHealthCondition } from "../exploration/companion-health.ts";
import "./companion-development.css";
import {
  ElementCrests,
  FiligreeSurface,
  PortraitCrest,
  ReliquaryBadge,
  StatChartBar,
} from "./ReliquaryPrimitives";

const PROGRESSION_ENTRIES = analyzeEvolutionGraph(SPECIES, MAX_LEVEL).entries;

type DetailTab = "overview" | "skills" | "development" | "compare";
type StorageSort = "level" | "number" | "name" | "element";
export type StorageView = { elementFilter: ElementId | "all"; sort: StorageSort };


function skillCoverageElements(skillIds: readonly string[]): string[] {
  const out = new Set<string>();
  for (const id of skillIds) {
    const sk = SKILLS[id];
    if (sk && sk.power > 0) {
      out.add(ELEMENTS[sk.element]?.name ?? sk.element);
    }
  }
  return [...out];
}

export function CompanionCard({
  beast,
  isLead,
  selected,
  onInspect,
  onInspectFocus,
  inspectLabel = "Inspect details",
  children,
}: {
  beast: Beast;
  isLead?: boolean;
  selected?: boolean;
  onInspect?: () => void;
  onInspectFocus?: () => void;
  inspectLabel?: string;
  children?: ReactNode;
}) {
  const sp = SPECIES[beast.speciesId]!;
  const st = currentStats(beast);
  const morph = describeMorphology(beast, sp);
  const hpPct = st.hp > 0 ? Math.max(0, Math.min(100, (beast.hp / st.hp) * 100)) : 0;
  const mpPct = st.mp > 0 ? Math.max(0, Math.min(100, (beast.mp / st.mp) * 100)) : 0;
  const nextExp = expToNext(beast.level);
  const expPct = beast.level >= MAX_LEVEL ? 100 : Math.max(0, Math.min(100, (beast.exp / nextExp) * 100));

  return (
    <article className={`beast-card rq-card${selected ? " beast-card-active is-selected" : ""}`}>
      <div className="rq-card-aside">
        <PortraitCrest speciesId={beast.speciesId} alt="" size="md" moonlit={beast.palette === "moonlit"} />
        <ElementCrests elements={sp.elements} />
      </div>
      <div className="rq-card-main">
        <div className="rq-card-header">
          <div>
            <h3>
              <span className="beast-name">{beast.nickname}</span>{" "}
              <small>Lv {beast.level}</small>
            </h3>
            <p className="rq-card-sub">
              {sp.name} · {RARITIES[sp.rarity]} · {sp.combatRole}
            </p>
          </div>
          <div className="rq-card-badges">
            {isLead ? <ReliquaryBadge tone="gold">Lead</ReliquaryBadge> : null}
            {beast.hp <= 0 ? <ReliquaryBadge tone="warning">Fainted</ReliquaryBadge> : null}
            {evolutionTarget(beast) ? <ReliquaryBadge tone="gold">Evolution ready</ReliquaryBadge> : null}
            {morph.isRare ? (
              <ReliquaryBadge tone="rare">{morph.rareLabel}</ReliquaryBadge>
            ) : (
              <ReliquaryBadge tone="bronze">{morph.build}</ReliquaryBadge>
            )}
          </div>
        </div>

        <div className="rq-card-meters">
          <div className="meter" role="group" aria-label={`Health ${beast.hp} of ${st.hp}`}>
            <div className="meter-head">
              <span className="meter-kicker">HP</span>
              <span className="meter-frac"><abbr title="Health" className="meter-abbr">HP</abbr> {beast.hp}/{st.hp}</span>
            </div>
            <div className="meter-track" aria-hidden><div className="meter-fill hp" style={{ width: `${hpPct}%` }} /></div>
          </div>
          <div className="meter" role="group" aria-label={`Mana ${beast.mp} of ${st.mp}`}>
            <div className="meter-head">
              <span className="meter-kicker">MP</span>
              <span className="meter-frac"><abbr title="Mana" className="meter-abbr">MP</abbr> {beast.mp}/{st.mp}</span>
            </div>
            <div className="meter-track" aria-hidden><div className="meter-fill mp" style={{ width: `${mpPct}%` }} /></div>
          </div>
          {beast.level < MAX_LEVEL ? (
            <div className="meter" role="group" aria-label={`EXP (experience) to next level: ${beast.exp} of ${nextExp}`}>
              <div className="meter-head">
                <span className="meter-kicker">EXP to next level</span>
                <span className="meter-frac"><abbr title="Experience to next level" className="meter-abbr">EXP</abbr> {beast.exp}/{nextExp}</span>
              </div>
              <div className="meter-track" aria-hidden><div className="meter-fill rq-exp-fill" style={{ width: `${expPct}%` }} /></div>
            </div>
          ) : (
            <p className="skills">Level cap reached</p>
          )}
        </div>

        <p className="rq-phys-line">
          {morph.measurementLabel}: {formatSizeCm(morph.sizeCm)} · {formatWeightKg(morph.weightKg)}
          {sp.evolves ? ` · Evolves Lv ${sp.evolves.level}` : ""}
        </p>

        <p className="beast-stats-line">
          ATK {st.atk} · DEF {st.def} · MAG {st.mag} · RES {st.res} · SPD {st.spd} · LCK {st.lck}
        </p>

        <div className="beast-actions">
          {onInspect ? (
            <button
              type="button"
              className="btn-ghost"
              onClick={onInspect}
              onFocus={onInspectFocus}
              data-companion-inspect=""
              data-companion-selected={selected || undefined}
              aria-label={`${inspectLabel} for ${beast.nickname}`}
            >
              Details &amp; Compare
            </button>
          ) : null}
          {children}
        </div>
      </div>
    </article>
  );
}

function PartyPanel({
  game,
  snap,
}: {
  game: ReliquaryGame;
  snap: Snapshot;
}) {
  const emptySlots = Math.max(0, 4 - snap.party.length);
  return (
      <div className="party-grid rq-party-list">
        {snap.party.map((b, index) => {
          const species = SPECIES[b.speciesId]!;
          const stats = currentStats(b);
          const nextExp = expToNext(b.level);
          const status = b.status ? STATUS_NAMES[b.status] : null;
          const health = companionHealthCondition(b.hp, stats.hp);
          const healthLabel = health === "fainted" ? "Fainted" : health === "critical" ? "Low HP" : null;
          return (
            <button
              key={b.uid}
              type="button"
              className={`rq-party-row${index === snap.menuIndex ? " is-selected" : ""}`}
              onClick={() => game.openCardMenu(b.uid)}
              onFocus={() => selectCompanionRow(game, index)}
              data-companion-inspect=""
              data-companion-selected={index === snap.menuIndex || undefined}
              aria-label={`Inspect ${b.nickname}, level ${b.level}. HP ${b.hp} of ${stats.hp}. MP ${b.mp} of ${stats.mp}.${index === 0 ? " Party lead." : ""}${status ? ` Status ${status}.` : ""}${healthLabel ? ` ${healthLabel}.` : ""}`}
            >
              <span className="rq-party-portrait"><PortraitCrest speciesId={b.speciesId} alt="" size="sm" /></span>
              <span className="rq-party-main">
                <span className="rq-party-head">
                  <strong>{b.nickname}</strong>
                  <small>Lv {b.level}{b.nickname === species.name ? "" : ` · ${species.name}`}</small>
                </span>
                <span className="rq-party-meta"><ElementCrests elements={species.elements} />{index === 0 ? <ReliquaryBadge tone="gold">Lead</ReliquaryBadge> : null}<ReliquaryBadge>{RARITIES[species.rarity]}</ReliquaryBadge>{evolutionTarget(b) ? <ReliquaryBadge tone="gold">Evolution ready</ReliquaryBadge> : null}{b.pendingSkills?.length ? <ReliquaryBadge tone="bronze">Skill ready</ReliquaryBadge> : null}{status ? <ReliquaryBadge tone="warning">{status}</ReliquaryBadge> : null}</span>
                <span className="rq-party-resources">
                  <span>HP {formatCombatNumber(b.hp)}/{formatCombatNumber(stats.hp)}</span>
                  <span>MP {formatCombatNumber(b.mp)}/{formatCombatNumber(stats.mp)}</span>
                  {healthLabel ? <span className="rq-party-health-warning">{healthLabel}</span> : null}
                  <span className="rq-party-extra">{b.level >= MAX_LEVEL ? "MAX" : `EXP ${b.exp}/${nextExp}`}</span>
                  <span className="rq-party-extra">{b.skills.length}/4 skills</span>
                </span>
              </span>
              <span className="rq-party-inspect">Inspect</span>
            </button>
          );
        })}
        {snap.party.length > 0 && emptySlots > 0
          ? Array.from({ length: emptySlots }).map((_, idx) => (
              <div key={`slot-empty-${idx}`} className="rq-empty-slot" role="status">
                <span>Empty Pact Slot</span>
                <small>Bind wild creatures or recall from Storage</small>
              </div>
            ))
          : null}
        {snap.party.length === 0 ? <p className="empty">No pact spoken yet. Visit the Binding Grove west of Elderhall to meet your first companion.</p> : null}
      </div>
  );
}

function StoragePanel({ game, snap, view, onViewChange }: {
  game: ReliquaryGame;
  snap: Snapshot;
  view: StorageView;
  onViewChange: (view: StorageView) => void;
}) {
  const { elementFilter, sort } = view;

  const filteredBox = snap.box
    .map((beast, boxIdx) => ({ beast, originalIndex: snap.party.length + boxIdx }))
    .filter(({ beast }) => {
      if (elementFilter === "all") return true;
      return SPECIES[beast.speciesId]?.elements.includes(elementFilter);
    })
    .sort((a, b) => {
      const spA = SPECIES[a.beast.speciesId]!;
      const spB = SPECIES[b.beast.speciesId]!;
      if (sort === "name") return a.beast.nickname.localeCompare(b.beast.nickname);
      if (sort === "number") return spA.collectionNumber - spB.collectionNumber;
      if (sort === "element") {
        return (spA.elements[0] ? ELEMENTS[spA.elements[0]].name : "").localeCompare(spB.elements[0] ? ELEMENTS[spB.elements[0]].name : "") || b.beast.level - a.beast.level;
      }
      return b.beast.level - a.beast.level || spA.collectionNumber - spB.collectionNumber;
    });

  return (
    <>
      <h3 className="sheet-section">Travelling companions</h3>
      <div className="party-grid">
        {snap.party.map((b, index) => (
          <CompanionCard
            key={b.uid}
            beast={b}
            isLead={index === 0}
            selected={index === snap.menuIndex}
            onInspect={() => game.openCardMenu(b.uid)}
            onInspectFocus={() => selectCompanionRow(game, index)}
          >
            <button
              type="button"
              className="btn-ghost"
              onClick={() => game.transferBeast(b.uid, "box")}
              aria-label={`Store ${b.nickname}`}
            >
              Store
            </button>
          </CompanionCard>
        ))}
      </div>

      <div className="rq-storage-bar">
        <h3 className="sheet-section">Stored creatures</h3>
        {snap.box.length > 0 ? (
          <div className="rq-filter-controls">
            <label className="rq-inline-select">
              <span>Element</span>
              <select
                aria-label="Filter stored creatures by element"
                value={elementFilter}
                onChange={(e) => onViewChange({ ...view, elementFilter: e.currentTarget.value as StorageView["elementFilter"] })}
              >
                <option value="all">All elements</option>
                {ELEMENT_LIST.map((el) => (
                  <option key={el} value={el}>{ELEMENTS[el]!.name}</option>
                ))}
              </select>
            </label>
            <label className="rq-inline-select">
              <span>Sort</span>
              <select
                aria-label="Sort stored creatures"
                value={sort}
                onChange={(e) => onViewChange({ ...view, sort: e.currentTarget.value as StorageSort })}
              >
                <option value="level">Highest Lv</option>
                <option value="number">Reliquary #</option>
                <option value="element">Element</option>
                <option value="name">Name</option>
              </select>
            </label>
          </div>
        ) : null}
      </div>

      <div className="party-grid">
        {filteredBox.map(({ beast: b, originalIndex }) => (
          <CompanionCard
            key={b.uid}
            beast={b}
            selected={originalIndex === snap.menuIndex}
            onInspect={() => game.openCardMenu(b.uid)}
            onInspectFocus={() => selectCompanionRow(game, originalIndex)}
          >
            <div className="action-with-hint">
              <button
                type="button"
                className="btn-ghost"
                disabled={snap.party.length >= 4}
                onClick={() => game.transferBeast(b.uid, "party")}
                aria-label={`Add ${b.nickname} to party`}
                aria-describedby={snap.party.length >= 4 ? `store-in-hint-${b.uid}` : undefined}
              >
                Add to party
              </button>
              {snap.party.length >= 4 ? (
                <p id={`store-in-hint-${b.uid}`} className="action-hint" role="note">
                  Party is full (4/4). Store a traveller first.
                </p>
              ) : null}
            </div>
          </CompanionCard>
        ))}
        {snap.box.length === 0 ? <p className="empty">No creatures in storage yet.</p> : null}
        {snap.box.length > 0 && filteredBox.length === 0 ? (
          <p className="empty">No stored creatures match that element.</p>
        ) : null}
      </div>
    </>
  );
}

function selectCompanionRow(game: ReliquaryGame, index: number) {
  if (game.menuIndex === index) return;
  game.setMenuIndex(index);
  game.emitPublic();
}

export function CompanionManagementPanel({ game, snap, storageView, onStorageViewChange }: {
  game: ReliquaryGame;
  snap: Snapshot;
  storageView: StorageView;
  onStorageViewChange: (view: StorageView) => void;
}) {
  const inStorage = snap.menu === "storage";
  return (
    <OverlayPanel
      key={inStorage ? "storage" : "party"}
      page="party"
      wide
      title={inStorage ? "Creature storage" : "Party"}
      subtitle={inStorage ? undefined : `Lead walks first in battle. Training costs ${PRACTICE_COST} cr and grants ${PRACTICE_LORE} EXP.`}
      onClose={game.cancel}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          if (!event.repeat) game.cancel();
          return;
        }
        const button = event.target instanceof HTMLElement ? event.target.closest("button") : null;
        if (!button) return;
        if (event.code === "KeyZ") {
          event.preventDefault();
          event.stopPropagation();
          if (!event.repeat) button.click();
          return;
        }
        if (!button.hasAttribute("data-companion-inspect")) return;
        const up = event.code === "ArrowUp" || event.code === "KeyW";
        const down = event.code === "ArrowDown" || event.code === "KeyS";
        if (!up && !down) return;
        // Storage can filter and sort independently of its roster index.
        const rows = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[data-companion-inspect]"));
        const index = rows.indexOf(button);
        event.preventDefault();
        event.stopPropagation();
        rows[(index + (up ? -1 : 1) + rows.length) % rows.length]?.focus();
      }}
    >
      <nav className="companion-management-nav" aria-label="Companion management">
        <button
          type="button"
          className="btn-ghost"
          aria-label="Party"
          aria-description={`${snap.party.length} of 4 active`}
          aria-current={inStorage ? undefined : "page"}
          onClick={() => { if (inStorage) game.openMenuSection("party", null); }}
        >
          Party <small>{snap.party.length}/4</small>
        </button>
        <button
          type="button"
          className="btn-ghost"
          aria-label="Storage"
          aria-description={`${snap.box.length} stored`}
          aria-current={inStorage ? "page" : undefined}
          onClick={() => { if (!inStorage) game.openMenuSection("storage", null); }}
        >
          Storage <small>{snap.box.length}</small>
        </button>
      </nav>
      <MenuActivityStatus game={game} snap={snap} />
      {inStorage
        ? <StoragePanel game={game} snap={snap} view={storageView} onViewChange={onStorageViewChange} />
        : <PartyPanel game={game} snap={snap} />}
    </OverlayPanel>
  );
}

function CompanionStory({ beast, flags }: { beast: Beast; flags: Snapshot["flags"] }) {
  const [page, turn] = useState(0);
  const [failed, fail] = useState(false);
  const memories = sharedMemories(beast, flags);
  const { nature, idle } = natureOf(beast);
  const sheet = familyKeys("battle", [beast.speciesId])[0]?.slice("pose_".length);
  const total = memories.length + 1;
  const index = page % total;
  return (
    <section className="companion-story" aria-label="Life together" data-element={SPECIES[beast.speciesId]?.elements[0]}>
      <div className="companion-figure">
        {sheet && !failed && isElderhallCandidateBuild()
          ? <PaintedPose sheet={sheet} name={beast.speciesId} className="story-pose" onError={() => fail(true)} />
          : <PortraitCrest speciesId={beast.speciesId} alt={beast.nickname} size="lg" />}
      </div>
      <div className="companion-scrap">
        <div aria-live="polite">
          <strong>{index === 0 ? nature : "Memory " + index + " of " + memories.length}</strong>
          <p>{index === 0 ? beast.nickname + " " + idle + "." : memories[index - 1]}</p>
        </div>
        {memories.length > 0 && <button type="button" className="btn-ghost" onClick={() => turn((index + 1) % total)}>
          {index === 0 ? "Memories" : index === memories.length ? "Personality" : "Next memory"}
        </button>}
      </div>
    </section>
  );
}

export function CompanionDetailOverlay({
  game,
  snap,
  onViewInReliquary,
  reliquaryButtonRef,
}: {
  game: ReliquaryGame;
  snap: Snapshot;
  onViewInReliquary: (speciesId: string, uid: string) => void;
  reliquaryButtonRef: RefObject<HTMLButtonElement | null>;
}) {
  const card = snap.cardMenu!;
  const allBeasts = [...snap.party, ...snap.box];
  const beast = allBeasts.find((b) => b.uid === card.uid);
  const [tab, setTab] = useState<DetailTab>("overview");
  const candidates = allBeasts.filter((b) => b.uid !== card.uid);
  const [compareUid, setCompareUid] = useState<string>(candidates[0]?.uid ?? "");
  const [equalLevel, setEqualLevel] = useState(true);
  const [trainingAttribute, setTrainingAttribute] = useState<keyof Stats>("atk");
  const [ascensionPath, setAscensionPath] = useState<AscensionPath | "">("");

  if (!beast) return null;
  const sp = SPECIES[beast.speciesId]!;
  const prog = PROGRESSION_ENTRIES[beast.speciesId];
  const stats = currentStats(beast);
  const t = TEMPERAMENTS[beast.temperament];
  const morph = describeMorphology(beast, sp);
  const morphMul = morphologyStatMultipliers(beast.morphology);
  const skillCoverage = skillCoverageElements(beast.skills);
  const skillLibrary = knownSkillIds(beast);
  const evolution = evolutionTarget(beast);
  const developed = beast as DevelopedBeast;
  const bond = Number.isFinite(developed.bond) ? Math.max(0, Math.floor(developed.bond!)) : 0;
  const nextBondRank = [25, 50, 75, 100, 150, 200, 300, 500].find((rank) => rank > bond);
  const nextAscension = canAscend(beast, Boolean(snap.flags.trial));
  const ascended = beast.ascension ? ASCENSION_PATHS[beast.ascension] : null;
  const trainingAttributes = Object.keys(TRAINING_ATTRIBUTES) as (keyof Stats)[];
  const breakdown = tab === "development" ? companionStatBreakdown(beast) : null;

  const actionLabels: Record<string, (nickname: string) => string> = {
    lead: (n) => `Make ${n} lead`,
    practice: () => `Train · ${PRACTICE_COST} cr`,
    learn: () => "Learn a new skill",
    rename: () => "Rename",
    store: (n) => `Store ${n}`,
    in: (n) => `Add ${n} to the party`,
  };

  const peer = candidates.find((c) => c.uid === compareUid) ?? candidates[0] ?? null;
  const peerSp = peer ? SPECIES[peer.speciesId]! : null;
  const peerMorph = peer && peerSp ? describeMorphology(peer, peerSp) : null;
  const compareLv = equalLevel ? Math.max(beast.level, peer?.level ?? beast.level) : null;
  const baseLeft = compareLv !== null ? calcStats(sp, compareLv, beast.ivs, beast.temperament, beast.morphology) : stats;
  const baseRight = peer && peerSp
    ? compareLv === null ? currentStats(peer) : calcStats(peerSp, compareLv, peer.ivs, peer.temperament, peer.morphology)
    : null;

  return (
    <>
      <div className="rq-tab-strip" role="tablist" aria-label="Companion details sections">
        {(
          [
            ["overview", "Overview"],
            ["skills", `Skills (${beast.skills.length})`],
            ["development", nextAscension ? "Ascension ready" : "Development"],
            ["compare", "Compare"],
          ] as [DetailTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`rq-tab-btn${tab === id ? " is-active" : ""}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          className="btn-ghost rq-tab-extra"
          ref={reliquaryButtonRef}
          onClick={() => onViewInReliquary(beast.speciesId, beast.uid)}
        >
          View in Reliquary
        </button>
      </div>

      {tab === "overview" ? (
        <FiligreeSurface className="rq-dossier-panel">
          <CompanionStory key={beast.uid} beast={beast} flags={snap.flags} />
          <div className="rq-entry-hero">
            <div className="rq-entry-meta">
              <div className="reliq-detail-head">
                <strong>{beast.nickname}</strong>
                {evolution ? <ReliquaryBadge tone="gold">Evolution ready</ReliquaryBadge> : null}
                {ascended ? <ReliquaryBadge tone="gold">{ascended.name}</ReliquaryBadge> : null}
                <ReliquaryBadge tone={morph.isRare ? "rare" : "bronze"}>
                  {morph.build} Build
                </ReliquaryBadge>
                <ReliquaryBadge tone="emerald">{sp.combatRole}</ReliquaryBadge>
              </div>
              <p className="rq-epithet">
                {sp.epithet} · {t.name} (+{t.up.toUpperCase()} / -{t.down.toUpperCase()})
              </p>
              <ElementCrests elements={sp.elements} />
              <p className="rq-data-line">{RARITIES[sp.rarity]} · {CLASSIFICATIONS[sp.classification]}</p>
              <p className="rq-data-line">
                Lineage: {prog?.familyIds.map((id) => id === sp.id || snap.seen[id] || snap.caught[id] ? SPECIES[id]!.name : "Undiscovered").join(" → ")}
                {prog?.category ? ` · ${CATEGORY_LABELS[prog.category]}` : ""}
              </p>
              <p className="rq-data-line">
                {morph.measurementLabel}: <strong>{formatSizeCm(morph.sizeCm)}</strong> (typical {formatSizeCm(sp.dimensions.typicalSizeCm)}) · Weight:{" "}
                <strong>{formatWeightKg(morph.weightKg)}</strong> (typical {formatWeightKg(sp.dimensions.typicalWeightKg)})
              </p>
              <p className="rq-data-line">
                Build trade-offs:{" "}
                <span>HP {Math.round((morphMul.hp - 1) * 100) >= 0 ? "+" : ""}{Math.round((morphMul.hp - 1) * 100)}%</span> ·{" "}
                <span>ATK {Math.round((morphMul.atk - 1) * 100) >= 0 ? "+" : ""}{Math.round((morphMul.atk - 1) * 100)}%</span> ·{" "}
                <span>DEF {Math.round((morphMul.def - 1) * 100) >= 0 ? "+" : ""}{Math.round((morphMul.def - 1) * 100)}%</span> ·{" "}
                <span>SPD {Math.round((morphMul.spd - 1) * 100) >= 0 ? "+" : ""}{Math.round((morphMul.spd - 1) * 100)}%</span> ·{" "}
                <span>LCK {Math.round((morphMul.lck - 1) * 100) >= 0 ? "+" : ""}{Math.round((morphMul.lck - 1) * 100)}%</span>
              </p>
            </div>
          </div>

          <section className="companion-development" aria-label="Bond and skill mastery">
            <div className="companion-development-head">
              <div><h4 className="rq-subhead">Pact Bond</h4><p>Bond {bond}{nextBondRank ? ` · next rank ${nextBondRank}` : ` · next power increase at ${(Math.floor(bond / 100) + 1) * 100}`}</p></div>
              <ReliquaryBadge tone={developed.palette === "moonlit" ? "rare" : "bronze"}>
                {developed.palette === "moonlit" ? "Moonlit palette" : "Standard palette"}
              </ReliquaryBadge>
            </div>
            <div className="companion-development-meter" role="meter" aria-label={`Pact bond ${bond}`} aria-valuenow={bond} aria-valuemin={0} aria-valuemax={nextBondRank ?? Math.max(500, bond)}>
              <span style={{ width: `${nextBondRank ? Math.min(100, (bond / nextBondRank) * 100) : 100}%` }} />
            </div>
            <p className="rq-data-line">Bond grants +{bondAccuracyBonus(bond)} accuracy points and +{(bondPowerBonus(bond) * 100).toLocaleString()}% damage.</p>
            <h4 className="rq-subhead">Skill Mastery</h4>
            <ul className="companion-mastery-list">
              {skillLibrary.map((skillId) => {
                const uses = Math.max(0, Math.floor(developed.skillUses?.[skillId] ?? 0));
                const bonus = skillMasteryAccuracyBonus(uses);
                const power = skillMasteryPowerBonus(uses);
                return <li key={`mastery-${skillId}`}><span>{SKILLS[skillId]?.name ?? skillId}</span><span>{uses} uses · +{bonus} accuracy{power ? ` · +${(power * 100).toLocaleString()}% damage` : ""}</span></li>;
              })}
              {skillLibrary.length === 0 ? <li className="companion-mastery-empty">Skills used in battle gain mastery over time.</li> : null}
            </ul>
          </section>

          <div className="rq-entry-sections">
            <div className="rq-info-block rq-span-2">
              <h4 className="rq-subhead">Battle Attributes</h4>
              <div className="rq-stats-grid">
                <StatChartBar label="HP" value={stats.hp} max={180} deltaPct={morph.hpDeltaPct} />
                <StatChartBar label="MP" value={stats.mp} max={140} />
                <StatChartBar label="ATK" value={stats.atk} max={140} deltaPct={morph.atkDeltaPct} />
                <StatChartBar label="DEF" value={stats.def} max={140} deltaPct={morph.defDeltaPct} />
                <StatChartBar label="MAG" value={stats.mag} max={140} />
                <StatChartBar label="RES" value={stats.res} max={140} />
                <StatChartBar label="SPD" value={stats.spd} max={140} deltaPct={morph.spdDeltaPct} />
                <StatChartBar label="LCK" value={stats.lck} max={140} deltaPct={morph.lckDeltaPct} />
              </div>
            </div>

            <div className="rq-info-block rq-span-2">
              <h4 className="rq-subhead">Elemental Profile</h4>
              <p className="rq-data-line">
                Admitted affinities: {sp.elements.map((el) => ELEMENTS[el]?.name ?? el).join(" / ")} · Offensive skill types: {skillCoverage.join(", ") || "Basic Strike"}
              </p>
            </div>
          </div>
        </FiligreeSurface>
      ) : null}

      {breakdown ? (
        <FiligreeSurface className="rq-dossier-panel">
          <section className="companion-development">
            <h4 className="rq-subhead">Attribute training</h4>
            <p className="rq-data-line">Effective techniques, victories, and bindings develop individual attributes. Four marks grant one point.</p>
            <div className="companion-development-actions">
              <label className="rq-inline-select">
                <span>Attribute</span>
                <select aria-label="Attribute to train" value={trainingAttribute} onChange={(event) => setTrainingAttribute(event.target.value as keyof Stats)}>
                  {trainingAttributes.map((key) => <option key={key} value={key}>{TRAINING_ATTRIBUTES[key]}</option>)}
                </select>
              </label>
              <button type="button" className="btn-primary" disabled={snap.gold < PRACTICE_COST || beast.hp <= 0}
                onClick={() => game.trainCompanionAttribute(beast.uid, trainingAttribute)}>
                Gain 1 {TRAINING_ATTRIBUTES[trainingAttribute]} · {PRACTICE_COST} crowns
              </button>
            </div>
            <dl className="companion-attributes">
              {trainingAttributes.map((key) => <div key={key}>
                <dt>{TRAINING_ATTRIBUTES[key]} <strong>{breakdown.final[key].toLocaleString()}</strong></dt>
                <dd>{breakdown.natural[key].toLocaleString()} natural
                  {breakdown.lineage[key] > 0 ? ` · +${breakdown.lineage[key].toLocaleString()} lineage` : ""}
                  {breakdown.training[key] > 0 ? ` · +${breakdown.training[key].toLocaleString()} training` : ""}
                  {breakdown.ascension[key] > 0 ? ` · +${breakdown.ascension[key]} Ascension` : ""}
                  {beast.training?.[key] ? ` · ${beast.training[key] % TRAINING_MARKS_PER_POINT}/${TRAINING_MARKS_PER_POINT} marks` : ""}
                </dd>
              </div>)}
            </dl>
            <details className="companion-attribute-help">
              <summary>How attributes work</summary>
              <p className="rq-data-line">Health absorbs damage. Mana fuels techniques. Attack and Defense govern physical damage. Magic and Resistance govern spells. Speed influences turn order. Luck improves hit and critical chances.</p>
              <p className="rq-data-line">Species, level, individual attributes, temperament, and build determine natural stats. Lineage knowledge applies to natural stats. Individual training and Ascension add points afterward.</p>
            </details>
          </section>
          <section className="companion-development" aria-label="Ascension">
            <h4 className="rq-subhead">Ascension</h4>
            {ascended ? (
              <p className="rq-data-line"><strong>{ascended.name}</strong> · {ascended.passive}</p>
            ) : (
              <>
                <p className="rq-data-line">Choose one permanent specialization earned through your history together.</p>
                <ul className="companion-mastery-list">
                  <li><span>Warden's trial</span><span>{snap.flags.trial ? "Completed" : "Available later in the chapter"}</span></li>
                  <li><span>Level</span><span>{beast.level} / {ASCENSION_REQUIREMENTS.level}</span></li>
                  <li><span>Pact bond</span><span>{bond} / {ASCENSION_REQUIREMENTS.bond}</span></li>
                  <li><span>Victories or successful bindings together</span><span>{beast.deeds ?? 0} / {ASCENSION_REQUIREMENTS.deeds}</span></li>
                </ul>
                {nextAscension ? (
                  <div className="companion-development-actions">
                    <label className="rq-inline-select">
                      <span>Ascension path</span>
                      <select aria-label="Ascension path" value={ascensionPath} onChange={(event) => setAscensionPath(event.target.value as AscensionPath | "")}>
                        <option value="">Choose a path</option>
                        {Object.entries(ASCENSION_PATHS).map(([id, path]) => <option key={id} value={id}>{path.name}</option>)}
                      </select>
                    </label>
                    {ascensionPath ? <>
                      <p className="rq-data-line">{Object.entries(ASCENSION_PATHS[ascensionPath].attributes)
                        .map(([key, value]) => `+${value} ${TRAINING_ATTRIBUTES[key as keyof Stats]}`).join(" · ")}
                        {" · "}{ASCENSION_PATHS[ascensionPath].passive}</p>
                      <button type="button" className="btn-primary" onClick={() => game.ascendOwnedCompanion(beast.uid, ascensionPath)}>
                        Ascend as {ASCENSION_PATHS[ascensionPath].name}
                      </button>
                    </> : null}
                  </div>
                ) : beast.hp <= 0 ? <p className="rq-data-line">Rest before Ascending.</p> : null}
              </>
            )}
          </section>
        </FiligreeSurface>
      ) : null}

      {tab === "skills" ? (
        <FiligreeSurface className="rq-dossier-panel">
          {beast.pendingSkills?.length ? (
            <div className="rq-pending-banner">
              <span>
                Queued offer: <strong>{SKILLS[beast.pendingSkills[0]!]?.name ?? beast.pendingSkills[0]}</strong>
              </span>
              <button
                type="button"
                className="btn-primary"
                onClick={() => game.openLearnMenu(beast.uid)}
              >
                Decide now
              </button>
            </div>
          ) : null}
          <div className="rq-skill-library" aria-label="Known skill library">
            <h4 className="rq-subhead">Known skill library</h4>
            <p className="rq-data-line">Choose up to four skills. Learned skills stay in the library when you change your loadout.</p>
            <div className="rq-skill-grid">
              {skillLibrary.map((skillId) => {
                const sk = SKILLS[skillId];
                if (!sk) return null;
                const equippedAt = beast.skills.indexOf(skillId);
                return (
                  <div key={`library-${skillId}`} className="rq-skill-card rq-skill-library-card">
                    <div className="rq-skill-head"><strong>{sk.name}</strong><span>{equippedAt >= 0 ? `Slot ${equippedAt + 1}` : "Library"}</span></div>
                    <p className="rq-skill-meta">{ELEMENTS[sk.element].name} · {sk.kind} · {sk.mp} MP
                      {sk.power > 0 ? ` · Power ${sk.power}` : ""} · Accuracy {sk.accuracy}%</p>
                    <p className="rq-data-line">{sk.desc}</p>
                    {equippedAt < 0 ? (
                      <label className="rq-inline-select">
                        <span>Equip to</span>
                        <select
                          aria-label={`Equip ${sk.name}`}
                          defaultValue=""
                          onChange={(event) => {
                            const slot = Number(event.target.value);
                            if (event.target.value !== "" && Number.isInteger(slot)) game.equipSkill(beast.uid, skillId, slot);
                          }}
                        >
                          <option value="">Choose slot</option>
                          {Array.from({ length: Math.min(4, beast.skills.length + 1) }, (_, slot) => (
                            <option key={slot} value={slot}>Slot {slot + 1}</option>
                          ))}
                        </select>
                      </label>
                    ) : <span className="rq-skill-equipped">Equipped</span>}
                  </div>
                );
              })}
            </div>
          </div>
        </FiligreeSurface>
      ) : null}

      {tab === "compare" ? (
        <FiligreeSurface className="rq-dossier-panel">
          {candidates.length === 0 ? (
            <p className="empty">Bind a second creature to compare stats, roles, and physical builds side by side.</p>
          ) : peer && peerSp && peerMorph && baseRight ? (
            <>
              <div className="rq-compare-controls">
                <label className="rq-inline-select">
                  <span>Compare against</span>
                  <select
                    aria-label="Choose companion to compare"
                    value={peer.uid}
                    onChange={(e) => setCompareUid(e.target.value)}
                  >
                    {candidates.map((cand) => (
                      <option key={cand.uid} value={cand.uid}>
                        {cand.nickname} ({SPECIES[cand.speciesId]?.name} Lv {cand.level})
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className={`rq-pill${equalLevel ? " is-active" : ""}`}
                  aria-pressed={equalLevel}
                  onClick={() => setEqualLevel((v) => !v)}
                >
                  {equalLevel ? `Scaled to Lv ${compareLv}` : "Actual levels"}
                </button>
              </div>
              <div className="rq-compare-heads">
                <div>
                  <strong>{beast.nickname}</strong> <small>Lv {compareLv ?? beast.level} · {morph.build} ({formatSizeCm(morph.sizeCm)})</small>
                </div>
                <div>
                  <strong>{peer.nickname}</strong> <small>Lv {compareLv ?? peer.level} · {peerMorph.build} ({formatSizeCm(peerMorph.sizeCm)})</small>
                </div>
              </div>
              <div className="rq-stats-grid">
                <StatChartBar label="HP" value={baseLeft.hp} max={180} compareValue={baseRight.hp} />
                <StatChartBar label="MP" value={baseLeft.mp} max={140} compareValue={baseRight.mp} />
                <StatChartBar label="ATK" value={baseLeft.atk} max={140} compareValue={baseRight.atk} />
                <StatChartBar label="DEF" value={baseLeft.def} max={140} compareValue={baseRight.def} />
                <StatChartBar label="MAG" value={baseLeft.mag} max={140} compareValue={baseRight.mag} />
                <StatChartBar label="RES" value={baseLeft.res} max={140} compareValue={baseRight.res} />
                <StatChartBar label="SPD" value={baseLeft.spd} max={140} compareValue={baseRight.spd} />
                <StatChartBar label="LCK" value={baseLeft.lck} max={140} compareValue={baseRight.lck} />
              </div>
            </>
          ) : null}
        </FiligreeSurface>
      ) : null}

      <h4 className="rq-manage-head">Companion Actions</h4>
      {evolution ? (
        <button
          type="button"
          className="btn-primary rq-evolution-ready rq-detail-evolution"
          onClick={() => game.requestEvolution(beast.uid)}
        >
          {snap.seen[evolution.id] || snap.caught[evolution.id] ? `Evolve to ${evolution.name}` : "Evolve now"}
        </button>
      ) : null}
      <ul className="menu-list">
        {card.actions.map((action, i) => (
          <li key={action}>
            <button
              type="button"
              className={i === snap.menuIndex ? "active" : ""}
              onClick={() => game.chooseMenu(i)}
            >
              {actionLabels[action]?.(beast.nickname) ?? action}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
