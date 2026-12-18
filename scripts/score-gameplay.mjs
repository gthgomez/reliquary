// Keep the labeled file outside the project and the detector blind to its pairing.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { inspectCommunication } from "./gameplay-communication.mjs";

const [path, digest] = process.argv.slice(2);
if (!path || !/^[0-9a-f]{64}$/.test(digest)) throw Error("Expected a frozen pair file and its SHA-256");
const data = await readFile(path);
if (createHash("sha256").update(data).digest("hex") !== digest) throw Error("Holdout digest mismatch");
const pairs = JSON.parse(data);
if (!Array.isArray(pairs) || !pairs.length) throw Error("Expected one or more pairs");
const domains = new Map();
for (const [index, { clean, faulty }] of pairs.entries()) {
  if (!clean?.kind || clean.kind !== faulty?.kind) throw Error("Mismatched domain in pair " + index);
  const key = clean.kind;
  if (!domains.has(key)) domains.set(key, { caught: 0, missed: 0, accepted: 0, falseAlarms: 0, errors: [] });
  const stats = domains.get(key);
  for (const [event, isFault] of [[clean, false], [faulty, true]]) {
    try {
      const flagged = inspectCommunication(event).length > 0;
      if (isFault) stats[flagged ? "caught" : "missed"]++;
      else stats[flagged ? "falseAlarms" : "accepted"]++;
    } catch (error) {
      stats.errors.push({ index, isFault, reason: error.message });
    }
  }
}
console.log(JSON.stringify({ digest, pairs: pairs.length, domains: Object.fromEntries(domains) }, null, 2));
if ([...domains.values()].some((d) => d.errors.length || d.missed || d.falseAlarms)) process.exitCode = 1;
