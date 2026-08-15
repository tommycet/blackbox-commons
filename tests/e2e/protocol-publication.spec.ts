import { expect, test } from "@playwright/test";

test("runs the synthetic review workflow and requires four explicit confirmations", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Protocol archaeology")).toBeVisible();
  await expect(page.getByText("Gated")).toBeVisible();
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByText(/candidates inferred/)).toBeVisible();
  const confirmButtons = page.getByRole("button", { name: "Confirm behavior" });
  await expect(confirmButtons).toHaveCount(4);
  for (let index = 0; index < 4; index += 1) await confirmButtons.nth(index).click();
  await expect(page.getByText("Ready to prepare")).toBeVisible();
});
