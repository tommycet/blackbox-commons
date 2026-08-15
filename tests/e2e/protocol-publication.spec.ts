import { expect, test } from "@playwright/test";

test("confirms four transitions and stores an encrypted capsule", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Protocol archaeology")).toBeVisible();
  await expect(page.getByText("Gated")).toBeVisible();

  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByText(/candidates inferred/)).toBeVisible();

  const confirmButtons = page.getByRole("button", { name: "Confirm behavior" });
  await expect(confirmButtons).toHaveCount(4);
  for (let index = 0; index < 4; index += 1) await confirmButtons.nth(index).click();
  await expect(page.getByText("Ready to prepare")).toBeVisible();

  await page.getByRole("button", { name: "Prepare encrypted capsule" }).click();
  await expect(page.getByText(/Encrypted capsule stored at fake:\/\//)).toBeVisible();

  const storedKeys = await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("blackbox-recovery-key:")));
  expect(storedKeys).toHaveLength(1);
});
