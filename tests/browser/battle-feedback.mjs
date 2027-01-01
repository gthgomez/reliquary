import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { makeBeast } from "../../src/game/content.ts";
import { enterBriarRoadBattle, measureTargetVisibility, startStaticServer, withBrowser } from "./helpers.mjs";

const output = process.env.RELIQUARY_FEEDBACK_EVIDENCE ?? "qa-evidence/battle-feedback";
await mkdir(output, { recursive: true });
const { server, baseUrl } = await startStaticServer();
try {
  await withBrowser(async page => {
    const { knownSkills: _known, nicknameCustomized: _custom, ...lead } = makeBeast("gravegnaw", 18, { random: () => 0.5 });
    await page.addInitScript(fixture => {
      localStorage.setItem("reliquary.save.v3", JSON.stringify(fixture));
      Math.random = () => 0.01;
    }, {
      version: 4, worldRevision: 5, playerName: "Rowan", mapId: "briar_road", x: 4, y: 22, dir: 2,
      party: [lead], box: [], gold: 230, playTime: 0, inventory: { tonic: 3 },
      flags: { starter: true }, seen: { gravegnaw: true }, caught: { gravegnaw: true },
    });
    await page.goto(baseUrl, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Continue", exact: true }).tap();
    await enterBriarRoadBattle(page);
    const metrics = [];
    for (const [width, height] of [[390, 844], [320, 568], [844, 390], [768, 1024], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
      const message = page.locator(".battle-footer-message");
      await page.waitForFunction(() => {
        const message = document.querySelector(".battle-footer-message");
        return message && message.clientHeight + 1 >= message.scrollHeight;
      }, undefined, { timeout: 3000 });
      const bounds = await message.evaluate(p => ({
        text: p.textContent, visible: p.clientHeight, total: p.scrollHeight,
        line: parseFloat(getComputedStyle(p).lineHeight),
      }));
      const selection = page.getByRole("group", { name: "Selected action" });
      const clipped = await selection.evaluate(el => el.scrollHeight > el.clientHeight + 1);
      if (clipped) {
        await selection.click({ position: { x: 2, y: 2 } });
        await page.keyboard.press("End");
        await page.waitForFunction(() => {
          const el = document.querySelector(".battle-selection");
          return el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
        });
      }
      const preview = await selection.evaluate(el => {
        const box = el.getBoundingClientRect();
        const footer = document.querySelector(".battle-footer").getBoundingClientRect();
        const last = el.lastElementChild;
        const textRect = () => {
          const range = document.createRange();
          range.selectNodeContents(last);
          return range.getBoundingClientRect();
        };
        const endVisible = textRect().top >= box.top - 1 && textRect().bottom <= box.bottom + 1;
        const separate = box.bottom <= footer.top + 1 || box.right <= footer.left + 1;
        return { separate, endVisible, height: box.height };
      });
      assert.ok(preview.separate && preview.endVisible, `${width}x${height} selected command and feedback must remain readable separately: ${JSON.stringify(preview)}`);
      if (clipped) {
        await page.keyboard.press("Home");
        await page.waitForFunction(() => document.querySelector(".battle-selection").scrollTop === 0);
      }
      metrics.push({ width, height, ...bounds });
      await page.screenshot({ path: join(output, `command-${width}x${height}.png`) });
      await writeFile(join(output, "metrics.json"), JSON.stringify(metrics, null, 2));
      assert.ok(bounds.visible + 1 >= bounds.total, `${width}x${height} encounter message fits at 200% text`);
      const commands = page.locator(".battle-action");
      assert.equal(await commands.count(), 6);
      for (const cmd of await commands.all()) {
        const hit = await measureTargetVisibility(cmd);
        assert.ok(hit.fullyVisible && hit.hitOk, `${width}x${height} cannot reach ${await cmd.innerText()}`);
      }
      await page.getByRole("button", { name: "Battle log" }).tap();
      await page.locator(".battle-recap").getByText(/wild Gutterrat/i).first().waitFor();
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Battle log");
      if (width === 320 || width === 390) {
        for (const command of ["Flee", "Strike"]) {
          await page.getByRole("button", { name: command, exact: true }).hover();
          await page.locator(".battle-selection-title").getByText(command, { exact: true }).waitFor();
          await selection.click({ position: { x: 2, y: 2 } });
          for (const key of ["Enter", "z", "Space"]) {
            await page.keyboard.press(key);
            assert.equal(await page.locator('.battle-controls[data-battle-phase="command"]:not([inert])').count(), 1, `reading ${command} consumed ${key}`);
          }
        }
      }
    }
    await page.getByRole("button", { name: "Strike", exact: true }).click();
    const skip = page.getByRole("button", { name: "Skip motion", exact: true });
    const action = await skip.evaluate(button => {
      const dock = button.closest(".battle-controls");
      const caption = dock.querySelector(".battle-footer-message");
      return {
        commands: dock.querySelectorAll(".battle-action").length,
        caption: caption.clientHeight > 0 && caption.textContent.trim(),
      };
    });
    assert.equal(action.commands, 0, "commands leave the field during action playback");
    assert.ok(action.caption, "the current action remains readable");
    await skip.click();
    await page.locator('.battle-controls[data-battle-phase="win"]').waitFor();
  }, { context: { viewport: { width: 390, height: 844 }, hasTouch: true } });
  console.log("[battle-feedback] enlarged feedback, six commands, history return and one-batch skip verified");
} finally {
  server.close();
}
