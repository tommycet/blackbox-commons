import { expect, test } from "@playwright/test";

test("requires four explicit confirmations before publication is prepared", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Protocol archaeology")).toBeVisible();
  await expect(page.getByText("Gated")).toBeVisible();
  for (let index = 0; index < 4; index += 1) {
    await page.getByRole("button", { name: "Confirm behavior" }).nth(index).click();
  }
  await expect(page.getByText("Ready to prepare")).toBeVisible();
});
