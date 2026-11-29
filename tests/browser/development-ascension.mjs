/** Qualifies the companion development controls using a v6 late-game fixture and ordinary UI input. */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { makeBeast } from "../../src/game/content.ts";
import { SAVE_KEY, SAVE_VERSION, WORLD_REVISION } from "../../src/game/save.ts";
import { measureTargetVisibility, startStaticServer, withBrowser } from "./helpers.mjs";

const viewports = [[320, 568], [390, 667], [390, 844], [412, 915], [640, 320], [844, 390], [1280, 800], [1440, 900]];
const evidencePath = resolve(process.env.RELIQUARY_DEVELOPMENT_EVIDENCE ?? "qa-evidence/development-ascension");
await mkdir(evidencePath, { recursive: true });
const { server, baseUrl } = await startStaticServer(0);
const report = [];
const firstPact = makeBeast("pyrefox", 20, { nickname: "Hearthkin", random: () => .5 });
Object.assign(firstPact, { uid: "first-pact-proof", bond: 54, deeds: undefined, evolutionHistory: ["emberkit"] });
const fixture = {
  version: 6,
  worldRevision: WORLD_REVISION,
  playerName: "Rowan",
  mapId: "elderhall",
  x: 12, y: 14, dir: 0, gold: 130, playTime: 300,
  party: [firstPact], box: [], inventory: { tonic: 2 },
  flags: { starter: true, trial: true, ending: true, ending_seen: true },
  seen: { emberkit: true, pyrefox: true }, caught: { emberkit: true, pyrefox: true },
};
try {
  for (const [width, height] of viewports) {
    const mobile = width <= 844;
    await withBrowser(async (page) => {
      page.setDefaultTimeout(12_000);
      await page.addInitScript(({ key, value }) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, value);
      }, { key: SAVE_KEY, value: JSON.stringify(fixture) });
      const saved = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
      const button = (name) => page.getByRole("button", { name, exact: typeof name === "string" });
      const activate = async (target) => {
        await target.and(page.locator(":enabled")).waitFor({ state: "visible" });
        await target.scrollIntoViewIfNeeded();
        const metrics = await measureTargetVisibility(target);
        assert.ok(metrics.fullyVisible && metrics.hitOk, JSON.stringify(metrics));
        if (mobile) await target.tap();
        else { await target.focus(); await target.press("Enter"); }
        return metrics.box;
      };
      const openCard = async () => {
        await activate(button("Menu"));
        await activate(button("Party"));
        await activate(button(/^Inspect Hearthkin, level 20/));
      };
      await page.goto(baseUrl);
      await activate(button("Continue"));
      await openCard();
      await activate(page.getByRole("tab", { name: "Development" }));
      await page.getByText("0 / 12").waitFor();
      assert.equal(await button(/^Ascend as/).count(), 0);
      await page.getByLabel("Attribute to train", { exact: true }).selectOption("def");
      const trainingTarget = await activate(button("Gain 1 Defense · 45 crowns"));
      assert.ok(trainingTarget.height >= 44, "Training target meets the minimum height");
      const trained = await saved();
      assert.equal(trained.version, SAVE_VERSION);
      assert.equal(trained.gold, 85);
      assert.equal(trained.party[0].training.def, 4);
      await page.getByText(/\+1 training/).waitFor();

      // Complete the individual deed requirement in an explicit fixture. The action,
      // clearance, reward, and persistence below still use ordinary game controls.
      trained.party[0].deeds = 12;
      await page.addInitScript(({ key, record }) => {
        if (sessionStorage.getItem("development-fixture-installed")) return;
        localStorage.setItem(key, JSON.stringify(record));
        sessionStorage.setItem("development-fixture-installed", "1");
      }, { key: SAVE_KEY, record: trained });
      await page.reload();
      await activate(button("Continue"));
      await openCard();
      await activate(page.getByRole("tab", { name: "Ascension ready" }));
      await page.getByLabel("Ascension path").selectOption("bulwark");
      assert.equal((await saved()).party[0].ascension, undefined, "Selection leaves the permanent choice uncommitted");
      const pathButton = button("Ascend as Bulwark");
      await pathButton.scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(evidencePath, `${width}x${height}-200pct-path.png`) });
      const ascensionTarget = await activate(pathButton);
      assert.ok(ascensionTarget.height >= 44, "Ascension target meets the minimum height");
      const adopted = await saved();
      assert.equal(adopted.party[0].ascension, "bulwark");
      assert.equal(adopted.party[0].uid, firstPact.uid);
      assert.equal(adopted.party[0].nickname, firstPact.nickname);
      assert.deepEqual(adopted.party[0].evolutionHistory, firstPact.evolutionHistory);
      assert.equal(adopted.chronicle.counters.ascension, 1);
      await page.reload();
      await activate(button("Continue"));
      await openCard();
      await activate(page.getByRole("tab", { name: "Development" }));
      await page.getByText(/Incoming technique damage is reduced by 5%/).waitFor();
      assert.equal(await button(/^Ascend as/).count(), 0);
      assert.equal((await saved()).chronicle.counters.ascension, 1);
      report.push({ width, height, scale: 2, input: mobile ? "touch" : "keyboard", trainingTarget, ascensionTarget });
    }, { context: { viewport: { width, height }, hasTouch: mobile }, textScale: 2 });
  }
} finally {
  server.close();
  await writeFile(join(evidencePath, "report.json"), JSON.stringify(report, null, 2) + "\n");
}
console.log(`[development-ascension] ${report.length} 200% text viewports passed training and Ascension`);
