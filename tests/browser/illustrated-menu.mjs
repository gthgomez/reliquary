/** Walk real buttons on a hash-pinned static build with a known shop save. */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { elderhallArtifactDigest } from "../../scripts/elderhall-release.mjs";
import { makeBeast, ITEMS } from "../../src/game/content.ts";
import { SAVE_KEY } from "../../src/game/save.ts";
import { launchQaChrome, startStaticServer, worldMap } from "./helpers.mjs";

const [root, digest, output, ...selection] = process.argv.slice(2);
const staticRoot = resolve(root);
assert.equal(elderhallArtifactDigest(staticRoot), digest);
const presets = {
  portrait: [390,844,1], landscape: [844,390,1], desktop: [1280,800,1],
  narrow: [320,568,2], wide: [844,390,2], small: [568,320,2],
};
const fallback = process.env.SCENE_ART_MODE === "fallback";
const samples = [];

async function visit(browser, url, view) {
  const [width,height,scale] = presets[view];
  const touch = view !== "desktop";
  const context = await browser.newContext({
    viewport: { width, height }, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1,
    serviceWorkers: "block", reducedMotion: scale === 2 ? "reduce" : "no-preference",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const errors = [];
  const sample = { view, errors, views: [], aborts: 0 };
  samples.push(sample);
  const mapId = ["landscape","wide"].includes(view) ? "keep_shop" : "shop_in";
  const party = ["emberkit","mirewhelp","briarling","gravepup"].map((id,i) => ({
    ...makeBeast(id, 8+i, { random: () => .5 }), uid: "tome-" + i,
    ...(i >= 2 ? { hp: 1 } : {}),
  }));
  const seen = Object.fromEntries(party.map(p => [p.speciesId,true]));
  const save = {
    version: 12, worldRevision: 5, playerName: "Rowan", mapId, x: 4, y: 5, dir: 3,
    worldMinutes: 540, gold: 52, playTime: 0,
    inventory: Object.fromEntries(Object.keys(ITEMS).map(k => [k, 3])),
    party, box: [], flags: { starter: true, trial: true }, seen, caught: seen, journeySeed: 8,
  };
  page.on("pageerror", e => errors.push(e.message));
  page.on("response", r => { if (r.status() >= 400) errors.push(r.status() + " " + new URL(r.url()).pathname); });
  const button = name => page.getByRole("button",{name,exact:true});
  const act = target => touch ? target.tap() : target.click();
  const shot = async id => {
    // A lazy portrait far below the fold may never start to load. Require
    // every picture actually in view to load before capturing the page.
    await page.waitForFunction(() => {
      const boundary = document.querySelector(".overlay-panel-body")?.getBoundingClientRect();
      return boundary && document.fonts.status === "loaded"
        && [...document.querySelectorAll('[role="dialog"] img')].every(i => {
          if (i.loading === "lazy") {
            const box = i.getBoundingClientRect();
            if (!box.height || box.bottom <= boundary.top || box.top >= boundary.bottom) return true;
          }
          return i.complete && i.naturalWidth > 0;
        });
    });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const proof = await page.evaluate(() => {
      const q = selector => [...document.querySelectorAll(selector)];
      const scroller = document.querySelector(".overlay-panel-body")?.getBoundingClientRect();
      const illustration = document.querySelector(".rq-headpiece img");
      const slot = illustration?.parentElement.getBoundingClientRect();
      const heading = document.querySelector("#overlay-panel-title")?.getBoundingClientRect();
      const visible = !!illustration?.getClientRects().length;
      const buttons = q('.overlay-panel-foot button, .menu-list button, .shop-tabs button, .shop-buy-btn, .companion-management-nav button, .rq-entry-nav button');
      const first = document.querySelector(".lantern-primary button, .reliq-btn")?.getBoundingClientRect();
      const visibleInBody = selector => {
        const box = document.querySelector(selector)?.getBoundingClientRect();
        return !!(box?.width && box.height && scroller && box.top >= scroller.top - 1
          && box.bottom <= scroller.bottom + 1 && box.left >= scroller.left - 1 && box.right <= scroller.right + 1);
      };
      const icons = q('[role="dialog"] img.rq-icon, [role="dialog"] img.rq-product');
      return {
        folio: visibleInBody(".rq-entry-nav") && visibleInBody(".rq-entry-hero > .rq-portrait")
          && visibleInBody("[data-reliquary-entry-title]"),
        shop: visibleInBody(".shop-tabs") && visibleInBody(".shop-row"),
        party: visibleInBody(".companion-management-nav") && visibleInBody(".rq-party-row"),
        firstVisible: !!(first && scroller && first.y >= scroller.y - 1 && first.bottom <= scroller.bottom + 1),
        title: document.querySelector("#overlay-panel-title")?.innerText,
        page: document.querySelector(".overlay-panel")?.dataset.page,
        art: illustration && [illustration.naturalWidth, illustration.naturalHeight, illustration.alt],
        visible,
        overlap: !!(slot && visible && heading && heading.right > slot.left + 1),
        small: buttons.filter(b => b.clientWidth && (b.getBoundingClientRect().width < 44
          || b.getBoundingClientRect().height < 44)).map(b => b.innerText),
        icons: icons.filter(i => i.naturalWidth && i.getAttribute("alt") === "").length,
        portraits: q('[role="dialog"] img').map(i => i.naturalWidth),
        extra: q('.overlay-panel, .overlay-panel-body').map(i => i.scrollWidth - i.clientWidth),
        bad: q('[role="dialog"] button').filter(b => b.clientWidth && (b.scrollWidth > b.clientWidth + 1
          || b.scrollHeight > b.clientHeight + 1))
          .map(b => b.innerText),
      };
    });
    const pageId = {journal:"chronicle",index:"reliquary",folio:"reliquary",detail:"shop",sell:"shop"}[id] ?? id;
    assert.equal(proof.page, pageId);
    assert.deepEqual(proof.art, fallback ? null : [240,60,""], id + " art");
    if (!fallback && scale === 1) assert.ok(proof.visible, id + " illustration");
    assert.equal(proof.overlap, false, id + " heading collision");
    assert.deepEqual(proof.small, [], id + " action size");
    if (id === "folio") assert.ok(proof.folio, "Entry opens on the name, portrait and page controls");
    sample.views.push({id,...proof});
    await page.screenshot({ path: join(output,view+"-"+id+".png") });
    if (id === "pack") {
      // Quiet Bell works without a target. Keep it selected while
      // reading the stones so that an unintended confirmation is observable.
      const list = page.getByRole("region", { name: "Binding stones" });
      const bell = page.getByRole("button", { name: /Quiet Bell/ });
      const quantity = bell.locator("em");
      await page.keyboard.press("ArrowUp");
      await page.locator(".menu-list button.active", { hasText: "Quiet Bell" }).waitFor();
      assert.equal(await quantity.innerText(), "×3");
      await page.keyboard.press("Tab");
      assert.ok(await list.evaluate(el => el === document.activeElement), "reachable stones");
      for (const key of ["Enter", "Space", "KeyZ", "KeyW", "KeyS", "ArrowUp", "ArrowDown"]) {
        await page.keyboard.press(key);
        assert.ok(await list.evaluate(el => el === document.activeElement), key + " keeps reading focus");
        assert.ok(await bell.evaluate(el => el.classList.contains("active")), key + " kept the selected item");
        assert.equal(await quantity.innerText(), "×3", key + " while reading");
      }
      const stones = page.getByRole("heading", { name: "Binding stones", exact: true });
      await stones.scrollIntoViewIfNeeded();
      const rows = page.locator(".pack-stones li");
      const ids = Object.keys(save.inventory).filter(key => ITEMS[key]?.kind === "sigil");
      assert.equal(await rows.count(), ids.length);
      for (const [i,key] of ids.entries()) {
        const row = rows.nth(i);
        await row.scrollIntoViewIfNeeded();
        const text = row.locator("span");
        assert.equal(await text.first().innerText(), ITEMS[key].name);
        assert.equal(await text.last().innerText(), "×" + save.inventory[key]);
        // A native key scroll can still be settling. Read both halves
        // of the same row in one layout, even if it moves next frame.
        const [label, quantity] = await text.evaluateAll(parts =>
          [parts[0], parts.at(-1)].map(part => {
            const { x, y, width, height } = part.getBoundingClientRect();
            return { x, y, width, height };
          }));
        assert.ok(label.width > 0 && label.height > 0 && quantity.width > 0 && quantity.height > 0,
          "stone and quantity both have a visible box");
        assert.ok(label.x + label.width <= quantity.x && label.y <= quantity.y
          && quantity.y + quantity.height <= label.y + label.height + 1, "quantity must stay beside its stone");
      }
      await page.screenshot({ path: join(output,view+"-stones.png") });
      await page.keyboard.press("Tab");
      assert.ok(await button("Back").evaluate(el => el === document.activeElement), "reached Back");
      await page.keyboard.press("KeyZ");
      await act(button("Pack"));
      assert.equal(await quantity.innerText(), "×3", "Back cannot spend a Quiet Bell");

      // Two injured companions open a second screen. Holding confirm over
      // its Back button must neither treat the first target nor close Pack.
      const tonic = page.getByRole("button", { name: /Greater Tonic/ });
      await act(tonic);
      const targets = page.locator(".target-list button");
      await targets.first().waitFor();
      assert.equal(await targets.count(), 2);
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      assert.ok(await button("Back to the pack").evaluate(el => el === document.activeElement));
      await page.keyboard.down("KeyZ");
      await list.waitFor();
      await page.keyboard.down("KeyZ");
      await page.keyboard.up("KeyZ");
      assert.equal(await tonic.locator("em").innerText(), "×3", "Back cannot spend a tonic");
      await page.waitForFunction(() => document.activeElement?.matches('.menu-list button.active'));
      assert.ok(await tonic.evaluate(el => el === document.activeElement), "Back restores the chosen tonic");
    }
    if (proof.bad.length || proof.extra.some(w => w > 1)) errors.push(id+" overflow "+JSON.stringify(proof));
    if (["lantern","index"].includes(id) && !proof.firstVisible) errors.push(id + " first action below fold");
    if (width > height && ["shop","party"].includes(id) && !proof[id]) errors.push(id + " initial controls clipped");
    if (["pack","lantern","shop","journal"].includes(id)) assert.equal(proof.icons > 0, !fallback, id);
  };
  try {
    if (fallback) await page.route("**/game/poses/*", r => { sample.aborts++; return r.abort(); });
    await page.addInitScript(({ key, save }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(save));
    }, { key: SAVE_KEY, save });
    await page.goto(url);
    if (scale === 2) await page.evaluate(() => document.documentElement.style.setProperty("font-size","200%","important"));
    await act(button("Continue"));
    await worldMap(page, mapId).waitFor();
    await button("Menu").waitFor();
    if (!fallback) await page.waitForFunction(list => list.every(k =>
      performance.getEntriesByName("reliquary:image-decode:pose_" + k).length),
      ["goods","shopgoods","marks","headpieces","cameos","likeness_dawn","folio_dawn"]);
    await act(button("Menu"));
    await shot("lantern");
    for (const [menu,id] of [["Pack","pack"],["Party","party"],["Chronicle","journal"],["Reliquary","index"]]) {
      await act(button(menu));
      await page.locator(".lantern-menu").waitFor({ state: "hidden" });
      await shot(id);
      if (menu === "Reliquary") {
        const entry = button("Open Emberkit field entry");
        await act(entry);
        await page.locator(".rq-entry-hero").waitFor();
        await shot("folio");
        await page.keyboard.press("Escape");
      }
      for (let i=0;i<3 && !await button("Pack").isVisible();i++) {
        await page.keyboard.press("Escape");
        await page.waitForTimeout(130);
      }
    }
    await act(button("Close"));
    await button("Menu").waitFor();
    await page.keyboard.press("KeyZ");
    await button("Buy").waitFor();
    await shot("shop");
    await act(button("Sell"));
    await shot("sell");
    await act(page.locator(".shop-row").last());
    const detail = page.locator(".shop-detail");
    await detail.scrollIntoViewIfNeeded();
    const selection = page.locator(".shop-row[aria-pressed=true] .shop-row-name");
    assert.equal(await detail.locator(".shop-detail-name").innerText(), await selection.innerText());
    await shot("detail");
    await act(button("Leave"));
    await button("Menu").waitFor();
    if (fallback) assert.ok(sample.aborts > 0);
    if (scale === 2) {
      // No usable items means Back used to be the only tab stop. Exercise
      // the fixed footer and reach both ends without locator scrolling.
      const inventory = Object.fromEntries(Object.entries(save.inventory).filter(([id]) => ITEMS[id]?.kind === "sigil"));
      await page.evaluate(({ key, record }) => localStorage.setItem(key, JSON.stringify(record)),
        { key: SAVE_KEY, record: { ...save, inventory } });
      await page.reload();
      await page.evaluate(() => document.documentElement.style.setProperty("font-size","200%","important"));
      await act(button("Continue"));
      await worldMap(page, mapId).waitFor();
      await act(button("Menu"));
      await act(button("Pack"));
      const list = page.getByRole("region", { name: "Binding stones" });
      await list.waitFor();
      assert.equal(await page.locator(".menu-list button").count(), 0);
      assert.ok(await button("Back").evaluate(el => el === document.activeElement));
      await page.keyboard.press("Tab");
      assert.ok(await list.evaluate(el => el === document.activeElement));
      await page.keyboard.press("Home");
      await page.waitForFunction(() => document.querySelector(".overlay-panel-body").scrollTop === 0);
      await page.keyboard.press("PageDown");
      await page.keyboard.press("End");
      await page.waitForFunction(() => {
        const body = document.querySelector(".overlay-panel-body").getBoundingClientRect();
        const last = document.querySelector(".pack-stones li:last-child").getBoundingClientRect();
        return last.top >= body.top - 1 && last.bottom <= body.bottom + 1;
      });
      await page.screenshot({ path: join(output,view+"-stones-only.png") });
      await page.keyboard.press("Tab");
      assert.ok(await button("Back").evaluate(el => el === document.activeElement));
      await page.keyboard.press("Shift+Tab");
      assert.ok(await list.evaluate(el => el === document.activeElement));
      await page.keyboard.press("Escape");
      await button("Pack").waitFor();
      sample.keyboardStones = true;

      // One injured companion uses the last tonic directly, removing
      // the focused button. A held Z must not consume the remaining bell.
      const supplies = { ...inventory, quiet_bell: 1, greater_tonic: 1 };
      await page.evaluate(({ key, record }) => localStorage.setItem(key, JSON.stringify(record)),
        { key: SAVE_KEY, record: { ...save, party: party.slice(0, 3), inventory: supplies } });
      await page.reload();
      await page.evaluate(() => document.documentElement.style.setProperty("font-size","200%","important"));
      await act(button("Continue"));
      await worldMap(page, mapId).waitFor();
      await act(button("Menu"));
      await act(button("Pack"));
      const last = page.getByRole("button", { name: /Greater Tonic/ });
      await last.focus();
      await page.keyboard.down("KeyZ");
      await last.waitFor({ state: "detached" });
      await page.keyboard.down("KeyZ");
      await page.keyboard.up("KeyZ");
      const bell = page.getByRole("button", { name: /Quiet Bell/ });
      assert.ok(await bell.evaluate(el => el === document.activeElement && el.matches(".active")));
      assert.equal(await bell.locator("em").innerText(), "×1");
      await act(bell);
      await bell.waitFor({ state: "detached" });
      assert.ok(await button("Back").evaluate(el => el === document.activeElement));
      assert.equal(await page.locator(".menu-list button").count(), 0);
      sample.depleted = true;
    }
  } catch (err) {
    errors.push(String(err.stack || err));
    await page.screenshot({ path: join(output,view+"-error.png") }).catch(() => {});
  } finally {
    await context.close();
  }
  console.log(view, errors.length ? errors[0] : "PASS", sample.views.map(v => v.id).join(","));
  await writeFile(join(output,"results.json"), JSON.stringify({ digest,fallback,samples },null,2));
}

await mkdir(output);
const { server, baseUrl } = await startStaticServer(0,{getRoot: () => staticRoot});
let browser;
try {
  browser = await launchQaChrome();
  for (const view of selection.length ? selection : Object.keys(presets)) await visit(browser, baseUrl, view);
  assert.ok(samples.length && samples.every(s => !s.errors.length), "Check results.json");
  assert.equal(elderhallArtifactDigest(staticRoot), digest);
} finally {
  await browser?.close();
  server.close();
}
