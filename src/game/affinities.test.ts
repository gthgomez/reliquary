import assert from "node:assert/strict";
import test from "node:test";
import { ELEMENTS, ELEMENT_LIST, SKILLS, SPECIES, typeMod } from "./content.ts";

test("affinity labels preserve historical content identifiers", () => {
  assert.deepEqual(ELEMENT_LIST.map((id) => ELEMENTS[id].name), [
    "Fire", "Water", "Grass", "Earth", "Wind", "Lightning", "Ice", "Neutral", "Metal",
    "Poison", "Blood", "Light", "Dark", "Spirit", "Arcane", "Void", "Dragon", "Celestial",
  ]);
  assert.deepEqual(SPECIES.crownwyrm.elements, ["ember", "gale"]);
  assert.equal(SPECIES.crownwyrm.classification, "dragon");
  for (const id of ["nip", "slash", "ram", "restrain"]) assert.equal(SKILLS[id].element, "neutral");
  assert.equal(SKILLS.ironbite.element, "steel");
});

test("every single and dual matchup is positive and uses the authoritative relationships", () => {
  for (const id of ELEMENT_LIST) {
    const entry = ELEMENTS[id];
    assert.equal(new Set([...entry.strong, ...entry.weak]).size, entry.strong.length + entry.weak.length);
    for (const other of [...entry.strong, ...entry.weak]) assert.ok(ELEMENT_LIST.includes(other));
    for (const [index, first] of ELEMENT_LIST.entries()) {
      const single = entry.strong.includes(first) ? 1.75 : entry.weak.includes(first) ? 0.5 : 1;
      assert.equal(typeMod(id, [first]), single);
      for (const second of ELEMENT_LIST.slice(index + 1)) {
        const dual = typeMod(id, [first, second]);
        assert.equal(dual, single * typeMod(id, [second]));
        assert.ok(dual >= 0.25 && dual <= 3.0625);
      }
    }
    if (id !== "neutral") assert.ok(ELEMENT_LIST.some((other) => typeMod(other, [id]) > 1));
  }
  assert.equal(typeMod("lightning", ["tide", "stone"]), 0.875);
  assert.equal(typeMod("ice", ["dragon"]), 1.75);
  assert.equal(typeMod("void", ["celestial"]), 1.75);
});

test("bestiary defensive weakness reflects incoming damage and dual cancellation", async () => {
  const { elementMatchups } = await import("./systems/species-progression.ts");
  const profile = elementMatchups(["tide", "stone"]);
  assert.ok(!profile.weakAgainst.includes("Lightning"));
  assert.ok(profile.resistsAgainst.includes("Lightning"));
  assert.ok(profile.weakAgainst.includes("Grass"));
  assert.ok(!profile.weakAgainst.includes("Wind"));
});

test("exalted natural budgets exceed ordinary final forms without changing their stats", () => {
  const total = (id: string) => Object.values(SPECIES[id].base).reduce((sum, value) => sum + value, 0);
  assert.equal(total("cairnmaw"), 750);
  assert.equal(total("vesperion"), 851);
  assert.ok(total("cairnmaw") > total("crownwyrm"));
  assert.ok(total("vesperion") > total("cairnmaw"));
  assert.ok(total("cairnmaw") > total("emberkit") * 1.9);
});
