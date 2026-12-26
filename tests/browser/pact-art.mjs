/** Three separate new games. Real input only, no probes, injected saves or random overrides.
 * node --experimental-strip-types tests/browser/pact-art.mjs <static> <sha256> <evidence> [species...]
 */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { elderhallArtifactDigest } from "../../scripts/elderhall-release.mjs";
import { finishStarterPact } from "../../scripts/finish-starter-pact.mjs";
import { pathFor } from "../../scripts/natural-journey-path.mjs";
import { MAPS } from "../../src/game/maps.ts";
import { SAVE_KEY } from "../../src/game/save.ts";
import { collectGameAssets, isElderhallCandidateBuild } from "../../src/game/assets.ts";
import { launchQaChrome, startStaticServer, waitForGameBoot, worldMap } from "./helpers.mjs";

const [root, digest, output, ...selected] = process.argv.slice(2);
assert.ok(root && output && /^[a-f0-9]{64}$/.test(digest));
assert.equal(isElderhallCandidateBuild(),true, "Select the same world revision as the build");
const staticRoot = resolve(root);
assert.equal(elderhallArtifactDigest(staticRoot),digest);
const starters = {
  Emberkit: [390,844,4,7,6],
  Mirewhelp: [844,390,8,6,7],
  Briarling: [1280,800,11,7,8],
};
const baseline = process.env.SCENE_ART_MODE === "baseline";
const video = process.env.SCENE_ART_VIDEO === "1";
const large = process.env.SCENE_ART_LARGE === "1";
const samples = [];
const art = collectGameAssets().map(a => a.url).filter(s => /^\/game\/(art|landscapes|poses|surround)\//.test(s));
const drawChecks = baseline ? [] : art;
const movement = { KeyW: "North", KeyS: "South", KeyA: "West", KeyD: "East" };

async function route(browser, url, species) {
  const [width,height,x,y,exit] = starters[species];
  const touch = width < 1000;
  const viewport = large && species === "Emberkit" ? {width:320,height:568} : {width,height};
  const context = await browser.newContext({
    viewport, isMobile:touch, hasTouch:touch, deviceScaleFactor:1, serviceWorkers:"allow",
    ...(video ? {recordVideo:{dir:output,size:viewport}} : {}),
  });
  const page = await context.newPage();
  const clip = page.video();
  page.setDefaultTimeout(15000);
  const errors = [];
  const sample = {species,viewport,steps:[],checkpoints:[],errors};
  samples.push(sample);
  const button = name => page.getByRole("button",{name,exact:true});
  const act = target => touch ? target.tap() : target.click();
  const shot = id => page.screenshot({path:join(output,species + "-" + id + ".png")});
  const inspectText = async dialog => {
    await page.waitForTimeout(165);
    const result = await dialog.evaluate(async panel => {
      const rect = panel.getBoundingClientRect();
      const text = panel.querySelector(".dialog-content");
      const copy = panel.querySelector(".dialog-text");
      const line = parseFloat(getComputedStyle(copy).lineHeight);
      const page = panel.querySelector(".dialog-starter-heading") ? "inspect"
        : panel.querySelector(".dialog-pact-heading") ? "reflect" : null;
      const lines = text.getBoundingClientRect().height / line;
      const footer = panel.querySelector(".dialog-actions").getBoundingClientRect().top;
      const actions = [...panel.querySelectorAll("button")].filter(button =>
        !button.matches(".dialog-scroll") || button.checkVisibility({ visibilityProperty: true })).map(button => {
        const b = button.getBoundingClientRect();
        const visible = b.top >= rect.top-1 && b.bottom <= Math.min(innerHeight,rect.bottom)+1
          && b.left >= -1 && b.right <= innerWidth+1 && b.width >= 44 && b.height >= 44;
        return {label:button.textContent,visible};
      });
      const cue = () => {
        const button = panel.querySelector(".dialog-scroll");
        if (button) return button.checkVisibility({ visibilityProperty: true });
        const mark = getComputedStyle(panel.querySelector(".dialog-actions"), "::before");
        return mark.content !== "none" && parseFloat(mark.borderBottomWidth) > 0;
      };
      const long = text.scrollHeight - text.clientHeight > 1;
      const before = cue();
      const paint = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      text.scrollTop = text.scrollHeight;
      await paint();
      const bottom = copy.getBoundingClientRect().bottom <= text.getBoundingClientRect().bottom+1;
      const after = cue();
      text.scrollTop = 0;
      await paint();
      return {page,lines,footer,actions,bottom,line,long,before,after,body:text.clientHeight,width:text.clientWidth,overflow:text.scrollWidth-text.clientWidth};
    });
    (sample.large ??= []).push(result);
    await shot("large-" + sample.large.length);
  };
  const ready = async id => {
    await worldMap(page,id).waitFor();
    await button("Menu").waitFor();
  };
  const checkpoint = async name => {
    await act(button("Menu"));
    await act(button("Save"));
    await button("Menu").waitFor();
    const data = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
    const {mapId,dir,x,y,worldMinutes,version,worldRevision,party,gold,inventory,flags} = data;
    const state = {mapId,dir,x,y,worldMinutes,version,worldRevision,
      party: party.map(({uid,hp,mp,speciesId,nickname}) => ({uid,hp,mp,speciesId,nickname})),gold,inventory,flags};
    if (mapId !== "home") {
      assert.equal(data.chronicle.counters["discovery:elderhall:first-visit"], 1);
    }
    sample.checkpoints.push({name,state});
    return state;
  };
  const step = async key => {
    if (touch) await act(button(movement[key]));
    // A held key keeps moving after an instant warp. A tap queues one step.
    else await page.keyboard.press(key);
    sample.steps.push(key);
    await page.waitForTimeout(224);
  };
  const walk = async (start,x,y,to) => {
    const path = pathFor(MAPS[start.mapId],start,{x,y},start.flags);
    for (const move of path) await step(move.key);
    if (to) await ready(to);
    if (to === "grove" && !start.flags.starter && !baseline) {
      // A first visit to Elderhall can still be queued behind the save notice.
      // Wait through the notice, before opening the menu interrupts the title.
      const title = page.locator(".location-arrival-banner");
      await title.waitFor();
      sample.firstGroveTitle = await title.locator(".location-arrival-name").textContent();
      assert.equal(sample.firstGroveTitle, MAPS.grove.name);
      assert.equal(await title.getAttribute("data-location"), "grove");
      await page.waitForTimeout(300);
      await shot("arrival");
    }
    const point = await checkpoint(to || start.mapId);
    if (to) assert.equal(point.mapId,to);
    else assert.deepEqual([point.mapId,point.x,point.y],[start.mapId,x,y]);
    return point;
  };
  const finish = async () => {
    const next = page.locator(".dialog-next");
    await next.waitFor();
    for (let n=0; n<15 && await next.isVisible(); n++) await act(next);
    await next.waitFor({state:"hidden"});
    await button("Menu").waitFor();
  };
  const verifyOffline = async saved => {
    await context.setOffline(true);
    await page.reload({ waitUntil:"domcontentloaded",timeout:30000 });
    await waitForGameBoot(page);
    await act(button("Continue"));
    await ready(saved.mapId);
    assert.deepEqual(await checkpoint("offline-"+saved.mapId),saved);
    await page.waitForTimeout(520);
    await shot("offline-"+saved.mapId);
  };
  try {
    await page.goto(url,{waitUntil:"domcontentloaded"});
    await waitForGameBoot(page);
    assert.equal(await page.evaluate(key => localStorage.getItem(key),SAVE_KEY),null);
    await page.evaluate(async () => {
      await navigator.serviceWorker.register("/sw.js");
      await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((_,reject) => setTimeout(() => reject(new Error("No offline worker")),80000)),
      ]);
    });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller,null,{timeout:60000});
    await act(button("Start"));
    await finish();
    await ready("home");
    assert.equal(await page.evaluate(() => Boolean(window.__controlsTest || window.__reliquary?.startBattleWith)),false);
    const home = await checkpoint("start");
    assert.deepEqual([home.version,home.worldRevision,home.party.length],[12,5,0]);
    if (species === "Mirewhelp") await verifyOffline(home);
    let position = await walk(home,5,8,"elderhall");
    if (species === "Briarling") {
      position = await walk(position,13,11);
      await step("KeyW");
      await page.keyboard.press("KeyZ");
      await page.locator(".dialog-next").waitFor();
      const conversation = page.locator(".dialog-scene-npc");
      await conversation.waitFor();
      await conversation.evaluate(async panel => {
        await Promise.all(panel.getAnimations({subtree:true})
          .filter(a => a.animationName?.startsWith("dialogue-")).map(a => a.finished));
      });
      assert.equal(await conversation.evaluate(panel => getComputedStyle(panel).opacity), "1");
      await shot("elder");
      await finish();
    }
    position = await walk(position,0,10,"grove");
    await page.waitForTimeout(550);
    await shot("grove");
    if (!baseline && species === "Mirewhelp") {
      await page.locator('.app-status[data-notice-kind="activity"]').waitFor({state:"hidden"});
      assert.equal(await page.locator('.location-arrival-banner[data-location="elderhall"]').count(),0);
    }
    position = await walk(position,9,10);
    await step("KeyW");
    await page.keyboard.press("KeyZ");
    await page.getByText(/Choose with care/).first().waitFor();
    if (large) {
      await page.evaluate(() => document.documentElement.style.setProperty("font-size","200%","important"));
      await inspectText(page.locator(".dialog"));
    } else if (!baseline) {
      sample.sign = await page.locator(".dialog").evaluate(panel => {
        const map = document.querySelector(".game-canvas").getBoundingClientRect();
        const card = panel.getBoundingClientRect();
        const text = panel.querySelector(".dialog-text");
        const range = document.createRange();
        range.selectNodeContents(text);
        const copy = range.getBoundingClientRect();
        const close = panel.querySelector(".dialog-next").getBoundingClientRect();
        return {
          clear: Math.max(card.left - map.right, card.top - map.bottom),
          gap: close.top - copy.bottom, line: parseFloat(getComputedStyle(text).lineHeight),
          fits: copy.left >= card.left && copy.right <= card.right && close.bottom <= Math.min(card.bottom, innerHeight)
            && close.right <= Math.min(card.right, innerWidth) && close.width >= 44 && close.height >= 44,
        };
      });
      const { clear, gap, line, fits } = sample.sign;
      assert.ok(clear >= -1 && fits && gap >= 0 && gap <= 3 * line, JSON.stringify(sample.sign));
    }
    await shot("sign");
    await finish();
    position = await walk(position,x,y);
    await step("KeyW");
    await page.keyboard.press("KeyZ");
    await page.locator(".dialog-next").waitFor();
    await shot("choice");
    sample.meeting = await page.evaluate(() => {
      const scene = document.querySelector(".game-canvas").getBoundingClientRect();
      const panel = document.querySelector(".dialog-scene .dialog").getBoundingClientRect();
      const text = document.querySelector(".dialog-content");
      const gap = Math.max(panel.left-scene.right,panel.top-scene.bottom);
      return { gap, canvas: [scene.width,scene.height], body: text.clientHeight, copy: text.scrollHeight };
    });
    if (!baseline && !large) {
      assert.ok(sample.meeting.gap >= -1, "Pact panel covers the meeting");
      assert.ok(sample.meeting.body >= 44, "Pact copy lost its reading area");
    }
    const naming = async () => {
      if (!baseline) {
        const panel = page.locator(".name-prompt");
        sample.naming = await panel.evaluate(form => {
          const card = form.getBoundingClientRect();
          const scene = document.querySelector(".game-canvas").getBoundingClientRect();
          const input = form.querySelector("input").getBoundingClientRect();
          const actions = [...form.querySelectorAll("button")].map(button => {
            const rect = button.getBoundingClientRect();
            const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
            return rect.width >= 44 && rect.height >= 44 && button.scrollWidth <= button.clientWidth + 1
              && rect.top >= card.top && rect.bottom <= card.bottom && button.contains(hit);
          });
          return {
            gap: Math.max(card.left - scene.right, card.top - scene.bottom), actions,
            inside: card.left >= 0 && card.right <= innerWidth + 1 && card.top >= -1 && card.bottom <= innerHeight + 1,
            input: input.top >= card.top - 1 && input.bottom <= card.bottom + 1,
            overflow: form.scrollWidth - form.clientWidth,
          };
        });
        const { gap, actions, inside, input, overflow } = sample.naming;
        assert.ok(inside && actions.length === 2 && actions.every(Boolean) && overflow <= 1, JSON.stringify(sample.naming));
        assert.ok(input, "The name field is visible on opening");
        if (!large || width > height) assert.ok(gap >= -1, "The name panel covers the meeting");
      }
      await shot("naming");
    };
    await finishStarterPact(page,{species,onNamePrompt:naming,onDialogue:large ? inspectText : undefined});
    if (large) {
      assert.ok(sample.meeting.gap >= -1);
      for (const line of sample.large) {
        assert.ok(line.bottom && line.overflow <= 1 && line.body >= Math.max(44,line.line),JSON.stringify(line));
        assert.ok(line.actions.every(a => a.visible),JSON.stringify(line));
        assert.equal(line.before, line.long, "an overflowing page has a visible scroll cue");
        assert.equal(line.after, false, "the cue clears after the final line");
      }
      if (!baseline) {
        for (const [part,count] of [["inspect",3],["reflect",2]]) {
          const pages = sample.large.filter(p => p.page === part);
          assert.equal(pages.length,count,part);
          for (const page of pages) {
            assert.ok(page.lines >= 1.99 && Math.abs(Math.round(page.lines)-page.lines) < .01,
              "Read at least two full lines on opening " + JSON.stringify(page));
            assert.ok(Math.abs(page.footer-pages[0].footer) < 1, "Steady footer on " + part);
          }
        }
      }
      await page.evaluate(() => document.documentElement.style.removeProperty("font-size"));
    }
    await ready("grove");
    position = await checkpoint("pact");
    assert.deepEqual(position.party.map(b => b.speciesId),[species.toLowerCase()]);
    assert.ok(position.flags.starter && position.party[0].hp > 0);
    await shot("pact");
    const village = await walk(position,15,exit,"elderhall");
    assert.deepEqual([village.x,village.y],[1,10]);
    await verifyOffline(village);
    const back = await walk(village,0,9,"grove");
    await page.waitForTimeout(500);
    await shot("return");
    assert.deepEqual(back.party,village.party);
    let from = back;
    if (!baseline) {
      // The pact remains visible on returning offline. Walk directly over
      // the vacated stone, then leave by the same exit with no extra reward.
      const approach = await walk(back,x,y);
      await page.waitForTimeout(420);
      await shot("return-stone");
      from = await walk(approach,x,y-1);
      await shot("on-stone");
      assert.deepEqual(from.party,position.party);
      assert.deepEqual(from.inventory,position.inventory);
      assert.deepEqual(from.flags,back.flags);
      assert.equal(from.gold,position.gold);
    }
    let resume = await walk(from,15,exit,"elderhall");
    assert.deepEqual(resume.party,village.party);
    if (species === "Briarling") {
      for (const [building,streetX,streetY,exitX,exitY] of [
        ["guild_in",5,9,6,10],["shop_in",17,9,5,8],["inn_in",16,5,6,9],
      ]) {
        await walk(resume,streetX,streetY);
        await page.waitForTimeout(600);
        await shot("outside-"+building);
        await step("KeyW");
        await ready(building);
        const inside = await checkpoint(building);
        assert.equal(inside.mapId,building);
        await page.waitForTimeout(440);
        await shot("inside-"+building);
        resume = await walk(inside,exitX,exitY,"elderhall");
        assert.deepEqual([resume.x,resume.y],[streetX,streetY]);
        assert.deepEqual(resume.party,village.party);
      }
    }
    if (!baseline) {
      await page.waitForFunction(list => list.every(key =>
        performance.getEntriesByName("reliquary:image-decode:"+key).length),
        ["art_elderhall","art_elderhall-layers","art_grove","art_grove-layers","pose_rowan","pose_rowanJ","pose_elderMaren","pose_castFaces"]);
    }
    sample.cached = await page.evaluate(async paths => {
      const set = new Set();
      for (const key of await caches.keys()) {
        for (const request of await (await caches.open(key)).keys()) set.add(new URL(request.url).pathname);
      }
      let count = 0;
      for (const path of paths) {
        if (!set.has(path)) throw new Error("Missing cache record " + path);
        const response = await fetch(path);
        if (!response.ok) throw new Error("Offline response failed for " + path);
        const image = await createImageBitmap(await response.blob());
        if (image.width && image.height) count++;
        image.close();
      }
      return count;
    },drawChecks);
    assert.equal(sample.cached,drawChecks.length);
  } catch (error) {
    errors.push(String(error.stack || error));
    await shot("error").catch(() => {});
  } finally {
    await context.close();
    if (clip) {
      await clip.saveAs(join(output,species+".webm"));
      await clip.delete();
    }
  }
  console.log(species,errors.length ? errors[0] : "PASS",sample.steps.length,sample.cached);
  await writeFile(join(output,"results.json"),JSON.stringify({digest,browser:browser.version(),baseline,samples},null,2));
}

await mkdir(output);
const { server, baseUrl } = await startStaticServer(0,{getRoot:() => staticRoot});
let browser;
try {
  browser = await launchQaChrome();
  for (const species of selected.length ? selected : Object.keys(starters)) await route(browser,baseUrl,species);
  assert.ok(samples.length && samples.every(s => !s.errors.length),"Check results.json");
  assert.equal(elderhallArtifactDigest(staticRoot),digest);
} finally {
  await browser?.close();
  server.close();
}
