import { useLayoutEffect, useRef, useState } from "react";
import { ELEMENTS, ELEMENT_LIST, MAX_LEVEL, SKILLS, SPECIES } from "../../content";
import {
  analyzeEvolutionGraph,
  CATEGORY_LABELS,
} from "../../systems/species-progression";
import {
  emptyCombatResearch,
  formatMatchupRatio,
  selectResearch,
} from "../../systems/combat-knowledge.ts";
import { knownSkillIds } from "../../systems/progression.ts";
import {
  discoveryKnowledgeLevel,
  formatSizeCm,
  formatWeightKg,
} from "../../systems/morphology";
import { CLASSIFICATIONS, RARITIES } from "../../creature-classification.ts";
import { AFFINITY_REACTIONS } from "../../systems/affinity-reactions.ts";
import {
  getLineageCaptureBonus,
  getLineageCompanionBonus,
  getLineageDamageBonus,
  getLineageEscapeBonus,
  getNextLineageDamageThreshold,
  getRootLineageId,
} from "../../systems/chronicle.ts";
import { BRIAR_MAP_ID, BRIAR_SITES } from "../../world/briar-habitats.ts";
import { MAPS } from "../../maps.ts";
import type { ElementId, NaturalRarity, Snapshot, Stats } from "../../types";
import { skillDetails } from "../battle/battle-action-details.ts";
import "./BestiaryPanel.css";
import { CreaturePicture } from "./Illustration.tsx";
import {
  ElementCrests,
  FiligreeSurface,
  PortraitCrest,
  ReliquaryBadge,
  StatChartBar,
} from "./ReliquaryPrimitives";

const PROGRESSION_ENTRIES = analyzeEvolutionGraph(SPECIES, MAX_LEVEL).entries;
const COLLECTION = Object.values(SPECIES).sort((a, b) => a.collectionNumber - b.collectionNumber);
const ATTRIBUTES: ReadonlyArray<[keyof Stats, string]> = [
  ["hp", "HP"], ["mp", "MP"], ["atk", "Attack"], ["def", "Defense"],
  ["mag", "Magic"], ["res", "Resistance"], ["spd", "Speed"], ["lck", "Luck"],
];
const percent = (value: number) => value.toLocaleString(undefined, {
  style: "percent", maximumFractionDigits: 2,
});

type FilterKind = "all" | "bound" | "spotted" | "sealed";
type EvolutionFilter = keyof typeof CATEGORY_LABELS | "all";

type SortKind = "number" | "name" | "element" | "status";

export function BestiaryPanel({
  snap,
  selectedSpeciesId,
  onSelectSpecies,
}: {
  snap: Snapshot;
  selectedSpeciesId: string | null;
  onSelectSpecies(id: string): void;
}) {
  const knowledgeOf = (id: string) => discoveryKnowledgeLevel(id, snap.seen, snap.caught, snap.records, SPECIES[id]);
  const isKnown = (id: string) => knowledgeOf(id) !== "undiscovered";
  const allSpecies = COLLECTION.filter((sp) => sp.collection !== "legend" || isKnown(sp.id));
  const [filter, setFilter] = useState<FilterKind>("all");
  const [elementFilter, setElementFilter] = useState<ElementId | "all">("all");
  const [rarityFilter, setRarityFilter] = useState<NaturalRarity | "all">("all");
  const [classificationFilter, setClassificationFilter] = useState<keyof typeof CLASSIFICATIONS | "all">("all");
  const [evolutionFilter, setEvolutionFilter] = useState<EvolutionFilter>("all");
  const [sort, setSort] = useState<SortKind>("number");
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [entryTab, setEntryTab] = useState<"overview" | "research">("overview");
  const [filterMyTechniques, setFilterMyTechniques] = useState(false);
  const knownSpecies = allSpecies.filter((sp) => isKnown(sp.id));
  const availableElements = ELEMENT_LIST.filter((element) => knownSpecies.some((sp) => sp.elements.includes(element)));
  const availableRarities = (Object.keys(RARITIES) as NaturalRarity[]).filter((rarity) => knownSpecies.some((sp) => sp.rarity === rarity));
  const availableClassifications = (Object.keys(CLASSIFICATIONS) as (keyof typeof CLASSIFICATIONS)[]).filter((classification) => knownSpecies.some((sp) => sp.classification === classification));
  const availableCategories = (Object.keys(CATEGORY_LABELS) as (keyof typeof CATEGORY_LABELS)[])
    .filter((category) => knownSpecies.some((sp) => PROGRESSION_ENTRIES[sp.id]?.category === category));
  const pageView = selectedSpeciesId && isKnown(selectedSpeciesId) ? "entry" : "browse";
  const query = search.trim().toLocaleLowerCase();
  const hasMetadataCriteria = elementFilter !== "all" || rarityFilter !== "all"
    || classificationFilter !== "all" || evolutionFilter !== "all";

  const collectionSpecies = allSpecies.filter((sp) => sp.collection !== "legend");
  const boundCount = collectionSpecies.filter((sp) => Boolean(snap.caught[sp.id])).length;
  const spottedCount = collectionSpecies.filter((sp) => knowledgeOf(sp.id) === "encountered").length;
  const sealedCount = collectionSpecies.length - boundCount - spottedCount;
  const progressPct = collectionSpecies.length ? Math.round((boundCount / collectionSpecies.length) * 100) : 0;

  const filteredSpecies = allSpecies
    .filter((sp) => {
      const k = knowledgeOf(sp.id);
      if (k === "undiscovered") {
        return (filter === "sealed" || filter === "all") && !hasMetadataCriteria && !query;
      }
      if (filter === "sealed") return false;
      if (filter === "bound" && !snap.caught[sp.id]) return false;
      if (filter === "spotted" && k !== "encountered") return false;
      if (evolutionFilter !== "all" && PROGRESSION_ENTRIES[sp.id]?.category !== evolutionFilter) return false;
      if (rarityFilter !== "all" && sp.rarity !== rarityFilter) return false;
      if (elementFilter !== "all" && !sp.elements.includes(elementFilter)) return false;
      if (classificationFilter !== "all" && sp.classification !== classificationFilter) return false;
      return !query || sp.name.toLocaleLowerCase().includes(query);
    })
    .sort((a, b) => {
      const ka = knowledgeOf(a.id);
      const kb = knowledgeOf(b.id);
      if (sort === "name") {
        if (ka === "undiscovered" || kb === "undiscovered") {
          return ka === kb ? a.collectionNumber - b.collectionNumber : ka === "undiscovered" ? 1 : -1;
        }
        return a.name.localeCompare(b.name);
      }
      if (sort === "element") {
        if (ka === "undiscovered" || kb === "undiscovered") {
          return ka === kb ? a.collectionNumber - b.collectionNumber : ka === "undiscovered" ? 1 : -1;
        }
        const ea = !a.elements[0] ? "" : ELEMENTS[a.elements[0]].name;
        const eb = !b.elements[0] ? "" : ELEMENTS[b.elements[0]].name;
        return ea.localeCompare(eb) || a.collectionNumber - b.collectionNumber;
      }
      if (sort === "status") {
        const rank = { full: 0, encountered: 1, undiscovered: 2 };
        return rank[ka] - rank[kb] || a.collectionNumber - b.collectionNumber;
      }
      return a.collectionNumber - b.collectionNumber;
    });

  const gridAnchor = useRef<HTMLDivElement>(null);
  const gridPosition = useRef<{ scroll: number; speciesId: string } | null>(null);
  const visibleEntries = filteredSpecies.filter((sp) => isKnown(sp.id));
  const activeId = selectedSpeciesId && isKnown(selectedSpeciesId) ? selectedSpeciesId : null;
  const activeSp = activeId ? SPECIES[activeId] : null;
  const activeProg = activeId ? PROGRESSION_ENTRIES[activeId] : null;
  const activeKnowledge = activeSp ? knowledgeOf(activeSp.id) : "undiscovered";
  const activeRecord = activeSp ? snap.records[activeSp.id] : undefined;
  const observedHabitats = activeSp ? (snap.habitats[activeSp.id] ?? []) : [];
  const observedSites = BRIAR_SITES.filter((site) => site.speciesId === activeId && snap.flags[`observed_${site.id}`]);
  const allOwned = [...snap.party, ...snap.box];
  const knownTechniqueIds = new Set(allOwned.flatMap((b) => knownSkillIds(b)));
  const equippedTechniqueIds = new Set(snap.party.flatMap((b) => b.skills));
  const availableStrikeAffinities = [...new Set(snap.party.map((b) => SPECIES[b.speciesId]?.elements[0]).filter((e): e is ElementId => Boolean(e)))];
  const activeResearch = activeSp
    ? selectResearch(snap.combatResearch ?? emptyCombatResearch(), { speciesId: activeSp.id }, {
        isKnown: isKnown(activeSp.id),
        knownTechniqueIds,
        equippedTechniqueIds,
        availableStrikeAffinities,
        filterMyTechniques,
      })
    : null;
  const activeIndex = visibleEntries.findIndex((sp) => sp.id === activeId);
  const previousSpecies = activeIndex > 0 ? visibleEntries[activeIndex - 1] : undefined;
  const nextSpecies = activeIndex >= 0 ? visibleEntries[activeIndex + 1] : undefined;
  const chartMax = Math.max(120, ...Object.values(activeSp?.base ?? {}));
  const lineageId = activeId ? getRootLineageId(activeId) : null;
  const lineageRecord = lineageId ? snap.chronicle.lineages[lineageId] : undefined;

  const handleSelect = (id: string) => {
    if (!isKnown(id)) return;
    if (!selectedSpeciesId) {
      const scrolling = gridAnchor.current?.closest(".overlay-panel-body");
      gridPosition.current = { scroll: scrolling?.scrollTop ?? 0, speciesId: id };
    }
    onSelectSpecies(id);
  };
  useLayoutEffect(() => {
    const scrolling = gridAnchor.current?.closest<HTMLElement>(".overlay-panel-body");
    if (!scrolling) return;
    if (pageView === "entry") {
      scrolling.scrollTop = 0;
      scrolling.querySelector<HTMLElement>("[data-reliquary-entry-title]")?.focus({ preventScroll: true });
    } else if (gridPosition.current) {
      const { scroll, speciesId } = gridPosition.current;
      scrolling.scrollTop = scroll;
      scrolling.querySelector<HTMLElement>(`[data-reliquary-species="${speciesId}"]`)?.focus({ preventScroll: true });
      gridPosition.current = null;
    }
  }, [pageView, activeId]);

  return (
    <>
      <div ref={gridAnchor}>
        {pageView === "browse" ? (
          <div className="rq-bestiary-progress">
            <span className="rq-data-line">
              Discovered {boundCount + spottedCount}/{collectionSpecies.length} · Bound {boundCount} · Sighted {spottedCount} · Sealed {sealedCount}
            </span>
            <div className="rq-progress-track" role="progressbar" aria-label="Pact collection complete" aria-valuenow={progressPct}>
              <div className="rq-progress-fill" style={{ width: `${progressPct}%` }} />
            </div>
          </div>
        ) : null}
      </div>

      {pageView === "entry" && activeSp ? (
        <div className="rq-entry-toolbar">
          <div className="rq-entry-nav" aria-label="Bestiary entry navigation">
            <button
              type="button"
              className="btn-ghost"
              disabled={!previousSpecies}
              onClick={() => previousSpecies && handleSelect(previousSpecies.id)}
              aria-label={previousSpecies ? `Previous entry: ${previousSpecies.name}` : "No previous entry"}
            >
              ←<span className="rq-page-label"> Previous</span>
            </button>
            {activeIndex >= 0 ? <span>Entry {activeIndex + 1} of {visibleEntries.length}</span> : null}
            <button
              type="button"
              className="btn-ghost"
              disabled={!nextSpecies}
              onClick={() => nextSpecies && handleSelect(nextSpecies.id)}
              aria-label={nextSpecies ? `Next entry: ${nextSpecies.name}` : "No next entry"}
            >
              <span className="rq-page-label">Next </span>→
            </button>
          </div>
        </div>
      ) : null}

      {pageView === "entry" && activeSp && activeProg ? (
        <FiligreeSurface className="reliq-detail rq-bestiary-entry">
          <section aria-label={`${activeSp.name} lore and progression`}>
            <div className="rq-entry-hero">
              <PortraitCrest
                speciesId={activeSp.id}
                alt={activeKnowledge === "encountered" ? `${activeSp.name} silhouette` : activeSp.name}
                silhouette={activeKnowledge === "encountered"}
                size="lg"
              />
              <div className="rq-entry-meta">
                <div className="reliq-detail-head">
                  <span className="rq-num">#{String(activeSp.collectionNumber).padStart(3, "0")}</span>
                  <h2 className="rq-entry-title" tabIndex={-1} data-reliquary-entry-title>{activeSp.name}</h2>
                  <ReliquaryBadge tone={activeKnowledge === "full" ? "gold" : "bronze"}>
                    {activeKnowledge === "full" ? (snap.caught[activeSp.id] ? "Bound Record" : "Chronicle Complete") : activeSp.collection === "legend" ? "Legend Sighting" : "Field Sighting"}
                  </ReliquaryBadge>
                  <ReliquaryBadge tone="emerald">{activeSp.combatRole}</ReliquaryBadge>
                </div>
                <p className="rq-epithet">
                  {activeSp.epithet} · {CATEGORY_LABELS[activeProg.category]}
                </p>
                <ElementCrests elements={activeSp.elements} />
                <p className="rq-data-line">{RARITIES[activeSp.rarity]} · {CLASSIFICATIONS[activeSp.classification]}</p>
                {activeKnowledge === "full" ? (
                  <p className="rq-lore-copy">{activeSp.description}</p>
                ) : (
                  <p className="rq-lore-copy rq-muted-copy">
                    {activeSp.collection === "legend"
                      ? "A legendary sighting has been recorded. Defeat this creature to complete its Chronicle record."
                      : "Sighting recorded in the wild. Bind a specimen to complete this field record."}
                  </p>
                )}
              </div>
            </div>

            <div className="rq-tab-strip" role="tablist" aria-label="Reliquary entry sections">
              {(
                [
                  ["overview", "Overview"],
                  ["research", "Combat Research"],
                ] as const
              ).map(([tabId, label]) => (
                <button
                  key={tabId}
                  type="button"
                  role="tab"
                  aria-selected={entryTab === tabId}
                  className={`rq-tab-btn${entryTab === tabId ? " is-active" : ""}`}
                  onClick={() => setEntryTab(tabId)}
                >
                  {label}
                </button>
              ))}
            </div>

            {entryTab === "research" && activeResearch ? (
              <div className="rq-entry-sections" role="tabpanel" aria-label="Combat Research">
                <div className="rq-info-block rq-span-2">
                  <div className="rq-research-head">
                    <h3 className="rq-subhead">Combat Research</h3>
                    <label className="rq-research-filter">
                      <input
                        type="checkbox"
                        checked={filterMyTechniques}
                        onChange={(e) => setFilterMyTechniques(e.target.checked)}
                      />
                      <span>My techniques</span>
                    </label>
                  </div>
                  {activeResearch.affinitySummaries.length > 0 ? (
                    <div className="rq-research-summaries">
                      {activeResearch.affinitySummaries.map((s) => (
                        <span key={s.affinity} className="rq-research-chip">
                          {ELEMENTS[s.affinity]?.name ?? s.affinity}: {s.label}
                          {s.ratio ? ` ${formatMatchupRatio(s.ratio)}` : ""} ({s.confirmedCount})
                        </span>
                      ))}
                    </div>
                  ) : null}
                  {activeResearch.rows.length === 0 && activeResearch.reactions.length === 0 ? (
                    <p className="rq-data-line">
                      {filterMyTechniques
                        ? "No recorded techniques match My techniques."
                        : "Field notes are empty. Land a damaging technique on this creature to learn its matchup."}
                    </p>
                  ) : (
                    <>
                      <ul className="rq-research-list">
                        {activeResearch.rows.map((row) => (
                          <li key={`${row.affinity}:${row.techniqueId}`} className="rq-research-row">
                            <span>
                              {ELEMENTS[row.affinity]?.name ?? row.affinity} ·{" "}
                              <strong>{row.identified ? row.techniqueName : "Technique not yet identified"}</strong>
                            </span>
                            <span>
                              {row.label} {formatMatchupRatio(row.ratio)}
                              {row.historic ? " · Retest required" : row.pending ? " · Pending" : ""}
                            </span>
                          </li>
                        ))}
                      </ul>
                      {activeResearch.reactions.length > 0 ? (
                        <div className="rq-research-reactions">
                          <h4 className="rq-subhead">Observed Reactions</h4>
                          {activeResearch.reactions.map((rx) => (
                            <p key={rx.reaction} className="rq-data-line">
                              <strong>{rx.name}</strong> · {rx.description} · Seen in a battle with this creature
                              {rx.historic ? " · Retest required" : ""}
                            </p>
                          ))}
                        </div>
                      ) : null}
                    </>
                  )}
                  <p className="rq-data-line rq-muted-copy">
                    {activeResearch.testedCount} tested · Other techniques are untested.
                  </p>
                </div>
              </div>
            ) : activeKnowledge === "full" ? (
              <div className="rq-entry-sections">
                <div className="rq-info-block">
                  <h3 className="rq-subhead">Physical Profile &amp; Field Records</h3>
                  <p className="rq-data-line">
                    Typical {activeSp.dimensions.measurement}:{" "}
                    <strong>{formatSizeCm(activeSp.dimensions.typicalSizeCm)}</strong> · Weight:{" "}
                    <strong>{formatWeightKg(activeSp.dimensions.typicalWeightKg)}</strong>
                  </p>
                  <p className="rq-data-line">
                    {activeRecord?.smallestCm
                      ? `Bound range: ${formatSizeCm(activeRecord.smallestCm)} – ${formatSizeCm(activeRecord.largestCm ?? activeRecord.smallestCm)}${
                          activeRecord.lightestKg === undefined ? "" :
                            ` (${formatWeightKg(activeRecord.lightestKg)} – ${formatWeightKg(activeRecord.heaviestKg ?? activeRecord.lightestKg)})`
                        }`
                      : activeRecord?.encounteredMinCm
                        ? `Wild sighting range: ${formatSizeCm(activeRecord.encounteredMinCm)} – ${formatSizeCm(activeRecord.encounteredMaxCm ?? activeRecord.encounteredMinCm)}`
                        : "No personal field size extremes recorded yet."}
                  </p>
                  <p className="rq-data-line">
                    Bound: <strong>{activeRecord?.boundCount ?? (snap.caught[activeSp.id] ? 1 : 0)}</strong> · Wild victories:{" "}
                    <strong>{activeRecord?.defeatedCount ?? 0}</strong>
                  </p>
                </div>

                <div className="rq-info-block">
                  <h3 className="rq-subhead">Habitats &amp; Elemental Profile</h3>
                  <p className="rq-data-line">
                    {observedHabitats.length
                      ? `Recorded habitats: ${observedHabitats.join(", ")}`
                      : "No habitat observations recorded yet."}
                  </p>
                  {observedSites.map((site) => (
                    <p className="rq-data-line" key={site.id}>
                      {MAPS[BRIAR_MAP_ID].name} · {site.name} · {site.night ? "After dusk" : "Daylight"}
                    </p>
                  ))}
                  {activeSp.elements.map((element) => (
                    <p className="rq-data-line" key={element}>{ELEMENTS[element].name} · {ELEMENTS[element].description}</p>
                  ))}
                  {Object.values(AFFINITY_REACTIONS).filter(({ element }) => activeSp.elements.includes(element)).map((reaction) => (
                    <p className="rq-data-line" key={reaction.name}><strong>{reaction.name}</strong> · {reaction.description}</p>
                  ))}
                </div>

                <div className="rq-info-block rq-span-2">
                  <h3 className="rq-subhead">Species Base Attributes (Total {activeProg.bst})</h3>
                  <div className="rq-stats-grid">
                    {ATTRIBUTES.map(([id, label]) => (
                      <StatChartBar key={id} label={label} value={activeSp.base[id]} max={chartMax} />
                    ))}
                  </div>
                </div>

                <div className="rq-info-block rq-span-2">
                  <h3 className="rq-subhead">Evolution lineage</h3>
                  {activeProg.familyLength <= 1 ? (
                    activeProg.category === "variant" && activeSp.variantOf ? (
                      isKnown(activeSp.variantOf) ? (
                        <button type="button" className="rq-lineage-node" onClick={() => handleSelect(activeSp.variantOf!)}>
                          <span>Base form · {SPECIES[activeSp.variantOf]?.name}</span>
                        </button>
                      ) : <p className="rq-data-line">Regional variant · Base form sealed</p>
                    ) : <p className="rq-data-line">{activeProg.category === "exceptional"
                      ? "Exceptional creature with no natural evolution."
                      : "Single-stage species."}</p>
                  ) : (
                    <div className="rq-lineage-chain rq-lineage-vertical">
                      {activeProg.familyIds.map((stageId, idx) => {
                        const stageSp = SPECIES[stageId]!;
                        const stageKnown =
                          discoveryKnowledgeLevel(stageId, snap.seen, snap.caught, snap.records, stageSp) !== "undiscovered";
                        const prevStage = idx > 0 ? SPECIES[activeProg.familyIds[idx - 1]!] : null;
                        const prevStageKnown = prevStage
                          ? discoveryKnowledgeLevel(prevStage.id, snap.seen, snap.caught, snap.records, prevStage) !== "undiscovered"
                          : false;
                        const evoLvl = prevStageKnown && stageKnown ? prevStage?.evolves?.level : undefined;
                        return (
                          <div key={stageId} className="rq-lineage-step">
                            {idx > 0 ? (
                              <span className="rq-lineage-arrow">
                                {evoLvl ? `Level ${evoLvl} ` : null}<span aria-hidden="true">→</span>
                              </span>
                            ) : null}
                            {stageKnown ? (
                              <button
                                type="button"
                                className={`rq-lineage-node${stageId === activeSp.id ? " is-current" : ""}`}
                                aria-label={stageSp.name}
                                aria-current={stageId === activeSp.id ? "page" : undefined}
                                onClick={() => handleSelect(stageId)}
                              >
                                <CreaturePicture
                                  speciesId={stageId}
                                  small={knowledgeOf(stageId) !== "encountered"}
                                  className={knowledgeOf(stageId) === "encountered" ? "rq-silhouette-img" : undefined}
                                  alt="" width="48" height="48" loading="lazy"
                                />
                                <span>{stageSp.name}{stageId === activeSp.id ? <small>Current record</small> : null}</span>
                              </button>
                            ) : (
                              <div className="rq-lineage-node is-sealed" aria-label="Sealed lineage entry">
                                <span className="unknown" aria-hidden="true">◇</span>
                                <span>Sealed Entry</span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {pageView === "entry" ? (
                  <div className="rq-info-block rq-span-2">
                    <h3 className="rq-subhead">Natural Learnset</h3>
                    <div className="rq-learnset-chips">
                      {activeSp.learnset.map((entry) => {
                        const skill = SKILLS[entry.skill];
                        const detail = skillDetails(entry.skill, skill?.mp ?? 0);
                        return (
                          <article key={`${entry.level}-${entry.skill}`} className="rq-learnset-chip rq-technique-entry">
                            <strong>{detail.title} · Level {entry.level}</strong>
                            {skill ? <ElementCrests elements={[skill.element]} /> : null}
                            <p>{detail.description}</p>
                            <dl>
                              {detail.meta.filter(({ label }) => label !== "Element" && label !== "Matchup").map(({ label, value }) => (
                                <div key={label}><dt>{label}</dt> <dd>{value}</dd></div>
                              ))}
                            </dl>
                          </article>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
                {lineageId && lineageRecord ? (
                  <section className="rq-info-block rq-span-2" aria-label="Chronicle lineage mastery">
                    <h3 className="rq-subhead">Chronicle lineage mastery</h3>
                    <p className="rq-data-line">
                      {lineageRecord.sightings.toLocaleString()} sightings · {lineageRecord.defeats.toLocaleString()} defeats · {lineageRecord.captures.toLocaleString()} bindings
                    </p>
                    <ul className="codex-effects">
                      {([
                        ["damage against this lineage", getLineageDamageBonus(snap.chronicle, lineageId)],
                        ["attributes for companions of this lineage", getLineageCompanionBonus(snap.chronicle, lineageId)],
                        ["binding chance", Math.min(1, getLineageCaptureBonus(snap.chronicle, lineageId))],
                        ["escape chance", Math.min(1, getLineageEscapeBonus(snap.chronicle, lineageId))],
                      ] as const).filter(([, value]) => value > 0).map(([effect, value]) => (
                        <li key={effect}>+{percent(value)} {effect}</li>
                      ))}
                      <li>{(getNextLineageDamageThreshold(snap.chronicle, lineageId) - lineageRecord.defeats).toLocaleString()} defeats to the next damage bonus</li>
                    </ul>
                  </section>
                ) : null}
              </div>
            ) : (
              <div className="rq-entry-sections">
                <div className="rq-info-block rq-span-2">
                  <h3 className="rq-subhead">Field Sighting Summary</h3>
                  <p className="rq-data-line">
                    {observedHabitats.length
                      ? `Observed habitats: ${observedHabitats.join(", ")}`
                      : "Encountered on your journey."}
                  </p>
                  {observedSites.map((site) => (
                    <p className="rq-data-line" key={site.id}>
                      {MAPS[BRIAR_MAP_ID].name} · {site.name} · {site.night ? "After dusk" : "Daylight"}
                    </p>
                  ))}
                  {activeRecord?.encounteredMinCm ? (
                    <p className="rq-data-line">
                      Observed {activeSp.dimensions.measurement}:{" "}
                      {formatSizeCm(activeRecord.encounteredMinCm)}
                      {activeRecord.encounteredMaxCm && activeRecord.encounteredMaxCm !== activeRecord.encounteredMinCm
                        ? ` – ${formatSizeCm(activeRecord.encounteredMaxCm)}`
                        : ""}
                    </p>
                  ) : null}
                </div>
              </div>
            )}
          </section>
        </FiligreeSurface>
      ) : null}

      {pageView === "browse" ? (
        <>
          <div className="rq-filter-bar" role="region" aria-label="Find and filter Reliquary entries">
            <label className="rq-inline-select rq-codex-search">
              <span className="sr-only">Search known entries</span>
              <input
                type="search"
                aria-label="Search known entries"
                placeholder="Search"
                  autoComplete="off"
                  spellCheck={false}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            <div className="rq-filter-pills" role="group" aria-label="Discovery status">
              {([
                ["all", "All"],
                ["bound", "Bound"],
                ["spotted", "Sighted"],
                ["sealed", "Sealed"],
              ] as [FilterKind, string][]).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`rq-pill${filter === key ? " is-active" : ""}`}
                  aria-pressed={filter === key}
                  onClick={() => setFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <details
              className="rq-codex-filter-disclosure"
              open={filtersOpen}
              onToggle={(event) => setFiltersOpen(event.currentTarget.open)}
            >
              <summary>Filters &amp; sort{hasMetadataCriteria ? " · Active" : ""}</summary>
              <div className="rq-filter-controls">
                <label className="rq-inline-select">
                  <span>Evolution</span>
                  <select aria-label="Filter by evolution" value={evolutionFilter} onChange={(event) => setEvolutionFilter(event.target.value as EvolutionFilter)}>
                    <option value="all">All lineages</option>
                    {availableCategories.map((category) => (
                      <option key={category} value={category}>{CATEGORY_LABELS[category]}</option>
                    ))}
                  </select>
                </label>
                <label className="rq-inline-select">
                  <span>Affinity</span>
                  <select aria-label="Filter by affinity" value={elementFilter} onChange={(event) => setElementFilter(event.target.value as ElementId | "all")}>
                    <option value="all">All affinities</option>
                    {availableElements.map((el) => (
                      <option key={el} value={el}>{ELEMENTS[el]!.name}</option>
                    ))}
                  </select>
                </label>
                <label className="rq-inline-select">
                  <span>Classification</span>
                  <select aria-label="Filter by classification" value={classificationFilter} onChange={(event) => setClassificationFilter(event.target.value as keyof typeof CLASSIFICATIONS | "all")}>
                    <option value="all">All classifications</option>
                    {availableClassifications.map((classification) => (
                      <option key={classification} value={classification}>{CLASSIFICATIONS[classification]}</option>
                    ))}
                  </select>
                </label>
                <label className="rq-inline-select">
                  <span>Rarity</span>
                  <select aria-label="Filter by rarity" value={rarityFilter} onChange={(event) => setRarityFilter(event.target.value as NaturalRarity | "all")}>
                    <option value="all">All rarities</option>
                    {availableRarities.map((rarity) => (
                      <option key={rarity} value={rarity}>{RARITIES[rarity]}</option>
                    ))}
                  </select>
                </label>
                <label className="rq-inline-select">
                  <span>Sort</span>
                  <select aria-label="Sort Reliquary entries" value={sort} onChange={(event) => setSort(event.target.value as SortKind)}>
                    <option value="number">Reliquary #</option>
                    <option value="status">Discovery</option>
                    <option value="element">Affinity</option>
                    <option value="name">Name</option>
                  </select>
                </label>
              </div>
            </details>
          </div>

          <div className="reliq-grid" role="list" aria-label="Reliquary creature entries">
            {filteredSpecies.map((sp) => {
              const knowledge = knowledgeOf(sp.id);
              const bound = Boolean(snap.caught[sp.id]);
              const seen = knowledge === "encountered";
              const known = knowledge !== "undiscovered";
              const stateText = bound ? "Bound" : knowledge === "full" ? "Chronicle complete" : "Sighted";
              const numLabel = `#${String(sp.collectionNumber).padStart(3, "0")}`;
              const stateLabel = known
                ? `${sp.name} — ${stateText}`
                : `Uncatalogued entry ${numLabel}`;
              return (
                <div
                  key={sp.id}
                  role="listitem"
                  aria-label={known ? undefined : `Uncatalogued entry ${numLabel}`}
                  className={`reliq-cell${bound ? " have" : ""}${seen ? " seen" : ""}${known ? " is-known" : ""}`}
                  title={known ? stateLabel : `Uncatalogued entry ${numLabel}`}
                >
                  {known ? (
                    <button
                      type="button"
                      className="reliq-btn"
                      aria-label={`Open ${sp.name} field entry`}
                      aria-description={`${numLabel} · ${stateText} · ${sp.elements.map((element) => ELEMENTS[element].name).join(", ")}`}
                      data-reliquary-species={sp.id}
                      onClick={() => handleSelect(sp.id)}
                    >
                      <CreaturePicture
                        speciesId={sp.id}
                        small={!seen}
                        alt=""
                        width="64"
                        height="64"
                        loading="lazy"
                        className={seen ? "rq-silhouette-img" : ""}
                      />
                      <span className="codex-entry-copy">
                        <span className="codex-entry-state">{numLabel} · {stateText}</span>
                        <strong>{sp.name}</strong>
                        <ElementCrests elements={sp.elements} className="rq-codex-crests" />
                      </span>
                    </button>
                  ) : (
                    <>
                      <span className="rq-cell-num">{numLabel}</span>
                      <span className="unknown" aria-hidden="true">◇</span>
                      <span>Sealed</span>
                    </>
                  )}
                </div>
              );
            })}
          </div>
          {filteredSpecies.length === 0 ? (
            <p className="empty">{filter === "sealed"
              ? (query || hasMetadataCriteria ? "Clear search and attribute filters to view sealed entries." : "No sealed entries remain.")
              : "No known entries match these filters."}</p>
          ) : null}
        </>
      ) : null}
    </>
  );
}
