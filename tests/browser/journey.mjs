import assert from "node:assert/strict";
import { startStaticServer, withBrowser, waitForGameBoot, worldMap } from "./helpers.mjs";

const { server, baseUrl } = await startStaticServer(0);

try {
  await withBrowser(async (page) => {
    await page.goto(baseUrl, { waitUntil: "networkidle", timeout: 60_000 });
    await waitForGameBoot(page);
    await page.click("text=Start");
    for (let i = 0; i < 16; i += 1) {
      if ((await page.locator(".dialog").count()) === 0) break;
      await page.locator(".dialog-next").click({ timeout: 2000 }).catch(() => page.keyboard.press("Enter"));
      await page.waitForTimeout(120);
    }
    await worldMap(page, "home").waitFor({ timeout: 15_000 });
    assert.equal(await page.locator(".hud-place").count(), 0, "fresh journeys show the immersive HUD");
    await page.click(".hud-menu");
    await page.waitForSelector(".overlay-panel", { timeout: 5000 });
    await page.getByRole("button", { name: "Close", exact: true }).click();
  });
} finally {
  server.close();
}

console.log("[journey] title → world → menu smoke passed");
