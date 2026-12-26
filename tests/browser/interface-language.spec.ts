import { expect, test } from "@playwright/test";

test("reviewed Arabic interface copy loads and switches back without breaking settings", async ({ page }, testInfo) => {
  const widths = testInfo.project.name === "chromium-mobile" ? [360, 390] : [1440];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/settings");
    await expect(page.getByRole("heading", { name: "Workspace settings" })).toBeVisible();
    const arabic = page.getByRole("button", { name: "العربية", exact: true });
    await expect(arabic).toBeEnabled(); // Wait for the actual interactive UI, not SSR markup.
    await arabic.click();
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { name: "إعدادات مساحة العمل" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "لغة الواجهة" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "إعدادات مساحة العمل" })).toBeVisible();
    const english = page.getByRole("button", { name: "English", exact: true });
    await expect(english).toBeEnabled();
    await english.click();
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.getByRole("heading", { name: "Workspace settings" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Interface language" })).toBeVisible();
  }
});
