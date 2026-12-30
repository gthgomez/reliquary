/** Small-screen mine and puzzle regression using a prepared, legitimate save. */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { makeBeast } from "../../src/game/content.ts";
import { SAVE_KEY, SAVE_VERSION, WORLD_REVISION } from "../../src/game/save.ts";
import { startStaticServer, withBrowser, measureTargetVisibility } from "./helpers.mjs";

const evidence = process.env.RELIQUARY_HALL_EVIDENCE;
const { server, baseUrl } = await startStaticServer();
try {
  if (evidence) await mkdir(evidence, { recursive: true });
  await withBrowser(async page => {
    page.setDefaultTimeout(6800);
    const button = name => page.getByRole("button", { name, exact: true });
    const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
    const shot = name => evidence && page.screenshot({path:join(evidence, name + ".png")});
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    const state = {
      version: SAVE_VERSION, worldRevision: WORLD_REVISION, mapId: "ashenbarrow", x:5, y:6, dir:1,
      party:[makeBeast("briarling",9,{random:()=>.5})], box:[], gold:75, inventory:{}, playTime:200,
      seen:{briarling:true},caught:{briarling:true},flags:{starter:true,starter_pact_briarling:true},
      playerName:"Rowan", worldMinutes:560,
    };
    await page.goto(baseUrl);
    await page.evaluate(([key,save])=>localStorage.setItem(key,JSON.stringify(save)), [SAVE_KEY,state]);
    const open = async () => {
      await page.reload();
      await button("Continue").tap();
      await button("Menu").waitFor();
      await page.keyboard.press("KeyZ");
      await button("Descend").tap();
      await button("Step forward").waitFor();
      await page.evaluate(()=>document.fonts.ready);
    };
    try {
      await open();
      await shot("threshold");
      await page.keyboard.press("ArrowUp");
      await page.keyboard.press("ArrowUp");
      await page.keyboard.press("KeyZ");
      await page.getByText(/wick stays cold/).waitFor();
      assert.ok(!(await read()).flags.hall_lit);
      await button("Step right").tap();
      await button("Light Thorn").tap();
      await button("Step left").tap();
      await button("Step left").tap();
      await button("Light Ember").tap();
      await button("Step right").tap();
      await button("Light River").tap();
      await page.getByText(/Three lights run together/).waitFor();
      await button("Step back").tap();
      await button("Step back").tap();
      await page.waitForTimeout(430);
      await shot("solved");
      await button("Return to the mine").tap();
      const first = await read();
      assert.ok(first.flags.hall_lit);
      assert.equal(first.mapId, "ashenbarrow");
      assert.equal(first.x, 5); assert.equal(first.y, 6);
      await page.setViewportSize({width:844,height:390});
      await open();
      await page.getByText(/Three lights run together/).waitFor();
      await shot("landscape");
      for (const label of ["Step forward","Light River","Return to the mine"]) {
        await button(label).scrollIntoViewIfNeeded();
        assert.ok((await measureTargetVisibility(button(label))).hitOk, label);
      }
      await page.keyboard.press("Escape");
      await button("Menu").waitFor();
      const second = await read();
      assert.equal(second.gold, first.gold);
      assert.deepEqual(second.chronicle.counters, first.chronicle.counters);
      assert.deepEqual(errors, []);
      console.log("Wicks, wrong order, keyboard, touch, exit, persistence and revisit passed.");
    } catch (e) {
      await shot("failure");
      console.log((await page.locator("body").innerText()).slice(-600));
      throw e;
    }
  },{context:{hasTouch:true,isMobile:true,viewport:{width:390,height:844}}});
} finally { server.close(); }
