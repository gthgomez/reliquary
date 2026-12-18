import assert from "node:assert/strict";

/**
 * Advance through the Binding Grove starter flow using an explicit state machine.
 *
 * Sequence:
 * 1. Starter inspect description.
 * 2. Starter element and skills.
 * 3. Starter confirmation ("Bind <Species>").
 * 4. Native first-pact confirmation ("Make your first pact with <Species>?", default No -> explicit Yes).
 * 5. Naming prompt (nickname input or "Keep <Species>").
 * 6. Elder Maren conclusion dialogue.
 * 7. The named, living starter is committed in the journey record.
 */
export async function finishStarterPact(page, options = {}) {
  const timeout = options.timeout ?? 15_000;
  const start = Date.now();
  const expectedSpecies = options.species ?? "Emberkit";
  const nickname = options.nickname ?? null;

  while (Date.now() - start < timeout) {
    const dialog = page.locator(".dialog");
    const confirmation = page.getByRole("dialog", { name: `Make your first pact with ${expectedSpecies}?`, exact: true });
    const namePrompt = page.locator(".name-prompt");

    // 1. If neither dialog, confirmation, nor name prompt is visible, check if starter pact is settled
    if (!(await dialog.isVisible()) && !(await confirmation.isVisible()) && !(await namePrompt.isVisible())) {
      const expected = { name: nickname ?? expectedSpecies, speciesId: expectedSpecies.toLowerCase() };
      const committed = await page.evaluate(({ name, speciesId }) => {
        const record = JSON.parse(localStorage.getItem("reliquary.save.v3") ?? "null");
        const companion = record?.party?.find((beast) => beast.speciesId === speciesId && beast.nickname === name);
        return Boolean(companion?.hp > 0 && record.flags?.starter && !record.flags?.[`name_offer_starter:${companion.uid}`]);
      }, expected);
      if (committed) return;
    }

    // 2. Check if default-No first-pact confirmation is open
    if (await confirmation.isVisible()) {
      const no = confirmation.getByRole("button", { name: "No", exact: true });
      const yes = confirmation.getByRole("button", { name: "Yes", exact: true });
      await no.waitFor({ timeout: 2_000 });
      assert.ok(
        await no.evaluate((button) => button === document.activeElement),
        `first-pact confirmation for ${expectedSpecies} must default focus to No`,
      );
      await yes.click();
      await namePrompt.waitFor({ state: "visible", timeout: 5_000 });
      continue;
    }

    // 2. Check if name prompt is open
    if (await namePrompt.isVisible()) {
      if (options.onNamePrompt) {
        await options.onNamePrompt(page);
      }
      if (nickname) {
        const input = page.locator(".name-prompt input");
        await input.fill(nickname);
        await page.getByRole("button", { name: "Confirm name" }).click();
      } else {
        const keepBtn = page.locator(".name-prompt button").filter({ hasText: /Keep/ });
        await keepBtn.click();
      }
      await page.waitForTimeout(100);
      continue;
    }

    // 3. Check for the explicit pact commitment.
    const bindBtn = dialog.getByRole("button", { name: `Bind ${expectedSpecies}`, exact: true });
    if (await bindBtn.isVisible()) {
      await options.onDialogue?.(dialog);
      await bindBtn.click();
      await page.waitForTimeout(100);
      continue;
    }

    // 4. Check if another inspection or conclusion page is visible
    if (await dialog.isVisible()) {
      await options.onDialogue?.(dialog);
      await dialog.locator(".dialog-next").click();
      await page.waitForTimeout(100);
      continue;
    }

    await page.waitForTimeout(100);
  }

  const diag = await page.evaluate(() => ({
    dialog: document.querySelector(".dialog")?.textContent ?? null,
    namePrompt: document.querySelector(".name-prompt")?.textContent ?? null,
    map: document.querySelector("[data-world-map]")?.getAttribute("data-world-map") ?? null,
    buttons: [...document.querySelectorAll("button")].map((b) => b.textContent?.trim()),
  }));
  throw new Error(`Starter pact failed to complete within ${timeout}ms: ${JSON.stringify(diag)}`);
}
