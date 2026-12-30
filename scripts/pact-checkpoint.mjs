import assert from "node:assert/strict";

// Check the identity flags as written. Runtime readers can fall back to an
// Ember order or reconstruct the first partner on load, hiding a bad write.
function uniqueFlag(flags, prefix, expected) {
  const selected = Object.keys(flags).filter(k => flags[k] && k.startsWith(prefix));
  assert.deepEqual(selected, [prefix + expected], "Missing or ambiguous " + prefix + expected);
}

export function assertFirstPact({ party, flags }, route, uid) {
  assert.ok(uid && flags.starter, "Missing starter");
  uniqueFlag(flags, "first_pact_uid:", uid);
  uniqueFlag(flags, "starter_pact_", route.id);
  const starter = party.find(b => b.uid === uid);
  assert.equal(starter?.speciesId, route.id);
  assert.equal(starter.nickname, route.nickname);
}

export function assertFirstCamp(save, route, uid) {
  assertFirstPact(save, route, uid);
  for (const action of ["pet", "feed"]) assert.ok(save.flags["pact:" + action + ":" + uid], "Lost " + action);
}

export function assertPactJourney(save, route, uid, capturedUid) {
  assertFirstCamp(save, route, uid);
  const { flags, party } = save;
  uniqueFlag(flags, "road_rescue_UID:", uid);
  for (const method of ["ember", "tide", "verdant", "rope"])
    assert.equal(Boolean(flags["road_rescue_" + method]), method === route.method, "Wrong cart response " + method);
  for (const key of ["road_letter", "road_rescue", "road_waymark", "hall_lit", "trial", "ending", "ending_seen"])
    assert.ok(flags[key], "Lost " + key);
  assert.ok(!flags.road_shelter, "The same board was used twice");
  assert.ok(capturedUid && party.some(b => b.uid === capturedUid && b.nickname === "Fogmote"),
    "The captured companion changed identity");
}
