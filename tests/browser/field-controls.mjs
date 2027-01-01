// Public-shell test. No map probe or fixture, verifies real movement via the saved journey.
import assert from "node:assert/strict";
import { openOfflineSettings, startStaticServer, withBrowser, measureTargetVisibility } from "./helpers.mjs";
import { SAVE_KEY } from "../../src/game/save.ts";

const { server, baseUrl } = await startStaticServer();
try {
  await withBrowser(async page => {
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    const button = name => page.getByRole("button", { name, exact: true });
    const settings = ["Right-hand movement", "One step per touch", "Quiet scenery"];
    const point = async () => {
      await button("Menu").tap();
      await button("Save").tap();
      await button("Menu").waitFor();
      const { x, y, mapId } = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
      return { x, y, mapId };
    };
    await page.goto(baseUrl);
    await button("Start").tap();
    for (let i = 0; i < 3; i++) await page.locator(".dialog-next").tap();
    const before = await point();
    assert.equal(before.mapId, "home");
    await openOfflineSettings(page);
    for (const name of settings) {
      const box = page.getByRole("checkbox", { name, exact: true });
      assert.equal(await box.isChecked(), false);
      await box.tap();
      assert.ok(await box.isChecked());
    }
    await button("Back").tap();
    await button("Close").tap();
    for (const [width, height] of [[844,390], [360,740], [390,844]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(250);
      for (const name of ["North","South","East","West"]) {
        const { box, hitOk, fullyVisible } = await measureTargetVisibility(button(name));
        assert.ok(hitOk && fullyVisible && box.x + box.width / 2 > width / 2, name + " at " + width + " " + JSON.stringify(box));
      }
    }
    const b = await button("North").boundingBox();
    const x = b.x+b.width/2, y = b.y+b.height/2;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.waitForTimeout(620);
    await page.mouse.move(x-140,y);
    await page.mouse.up();
    await page.waitForTimeout(500);
    assert.deepEqual(await point(), before, "sliding off cancels a long press");
    await page.touchscreen.tap(x,y);
    await page.waitForTimeout(600);
    assert.deepEqual(await point(), { ...before, y: before.y - 1 }, "one touch, exactly one tile");
    await button("South").tap();
    await page.waitForTimeout(600);
    assert.deepEqual(await point(), before, "reverse the step");
    await button("South").tap();
    await page.locator('[data-world-map="elderhall"]').waitFor();
    await page.waitForTimeout(600);
    assert.deepEqual(await point(), {mapId:"elderhall", x:5, y:15}, "door stops on the entry tile");
    await page.reload();
    await button("Continue").tap();
    await openOfflineSettings(page);
    for (const name of settings) assert.ok(await page.getByRole("checkbox", { name, exact: true }).isChecked());
    assert.deepEqual(errors, []);
    console.log("Field controls passed at 844×390, 360×740 and 390×844. One tile, cancelled drag and reload verified.");
  }, { context: { hasTouch: true, isMobile: true, viewport: { width:390, height:844 } } });
} finally {
  server.close();
}
