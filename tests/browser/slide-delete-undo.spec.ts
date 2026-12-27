import { expect, test } from "@playwright/test";
import JSZip from "jszip";
import { readFile } from "node:fs/promises";

for (const width of [360, 390, 1440]) {
  test(`undoing one slide deletion preserves subsequent work at ${width}px`, async ({ page }, info) => {
    const mobile = width < 1024;
    test.skip(info.project.name !== (mobile ? "chromium-mobile" : "chromium-desktop"), "matching viewport");
    await page.setViewportSize({ width, height: 900 });
    // Extend only Sonner's auto-close callback in the test browser so slow
    // CI rendering does not expire the Undo affordance mid-sequence. The
    // application's real callback and user actions are otherwise unchanged.
    await page.addInitScript(() => {
      const nativeTimeout = window.setTimeout.bind(window);
      window.setTimeout = ((handler: TimerHandler, delay?: number, ...args: unknown[]) =>
        nativeTimeout(handler, typeof handler === "function" &&
          Function.prototype.toString.call(handler).includes("onAutoClose")
          ? Math.max(delay ?? 0, 30_000) : delay, ...args)) as typeof window.setTimeout;
    });
    await page.route("**/*", route => {
      if (new URL(route.request().url()).hostname === "127.0.0.1") return route.continue();
      return route.abort();
    });
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));

    await page.goto("/templates");
    await expect(page.getByTestId("templates-hydrated")).toBeAttached();
    await page.getByPlaceholder(/Search:/).fill("Brand Story");
    await expect(page.locator("article")).toHaveCount(1);
    await page.locator("article").getByRole("button", { name: /Edit sample/i }).click();
    await expect(page).toHaveURL(/\/presentations\/[^/]+\/editor/);
    const text = () => page.getByRole("textbox", { name: "Edit template text" }).first();
    await expect(text()).toBeVisible();

    if (mobile) await page.getByRole("tab", { name: "Slides" }).click();
    const visibleThumbs = page.locator('[data-testid="rail-thumb-frame"]:visible');
    const count = await visibleThumbs.count();
    expect(count).toBeGreaterThan(2);
    const secondRow = visibleThumbs.nth(1).locator("../..");
    if (!mobile) await secondRow.hover();
    await secondRow.getByRole("button", { name: "Delete slide" }).click();
    await expect(visibleThumbs).toHaveCount(count - 1);

    const replacement = "Synthetic edit after deletion";
    if (mobile) {
      // The mobile rail remains open: duplicate another slide before undoing
      // the earlier deletion. This is a second independent edit, not a redo.
      await visibleThumbs.nth(1).locator("../..").getByRole("button", { name: "Duplicate slide" }).click();
      await expect(visibleThumbs).toHaveCount(count);
    } else {
      await text().fill(replacement);
      await text().press("Tab");
      await expect(text()).toHaveValue(replacement);
    }
    const toastUndo = page.locator("[data-sonner-toast]").filter({ hasText: "Slide deleted" }).getByRole("button", { name: "Undo" });
    await expect(toastUndo).toBeVisible();
    await toastUndo.click();
    const expectedCount = count + (mobile ? 1 : 0);
    // Observe what actually happened, then check persistence and exported bytes
    // even on a failing baseline so the evidence describes the user outcome.
    await page.waitForTimeout(500);
    const restoredCount = await visibleThumbs.count();
    const afterUndo = mobile ? null : await text().inputValue();

    await page.reload();
    await expect(text()).toBeVisible();
    const persisted = mobile ? null : await text().inputValue();
    if (mobile) await page.getByRole("tab", { name: "Slides" }).click();
    const persistedCount = await visibleThumbs.count();

    const download = page.waitForEvent("download", { timeout: 30000 });
    if (mobile) await page.getByRole("button", { name: "PPTX" }).click();
    else {
      await page.getByRole("button", { name: "Export", exact: true }).click();
      await page.getByRole("menuitem", { name: /PowerPoint \(\.pptx\)/ }).click();
    }
    const file = await download;
    const zip = await JSZip.loadAsync(await readFile(await file.path()));
    const firstSlideXml = await zip.file("ppt/slides/slide1.xml")?.async("string");
    const actualSlideCount = Object.keys(zip.files).filter(name => /^ppt\/slides\/slide\d+\.xml$/.test(name)).length;
    const exported = mobile ? null : firstSlideXml?.includes(replacement) ?? false;
    console.log(JSON.stringify({ width, count, expectedCount, restoredCount, persistedCount, afterUndo, persisted, actualSlideCount, exported, errors }));
    expect(restoredCount).toBe(expectedCount);
    expect(persistedCount).toBe(expectedCount);
    expect(actualSlideCount).toBe(expectedCount);
    if (!mobile) {
      expect(afterUndo).toBe(replacement);
      expect(persisted).toBe(replacement);
      expect(exported).toBe(true);
    }
    expect(errors).toEqual([]);
  });
}
