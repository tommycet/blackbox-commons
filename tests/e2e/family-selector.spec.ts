import { expect, test } from "@playwright/test";

test("lets a judge switch controller family and infer a Hopper protocol", async ({ page }) => {
  await page.goto("/");
  const select = page.getByLabel("Controller family");
  await expect(select).toHaveValue("Candlepin-2008");

  await select.selectOption("Hopper-1994");
  await expect(page.getByText("Hopper-1994").first()).toBeVisible();

  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByText(/Hopper-1994: 3 synthetic sessions imported/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm behavior" })).not.toHaveCount(0);
});

test("clears prior evidence when the family changes", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByText(/Candlepin-2008: 3 synthetic sessions/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm behavior" })).toHaveCount(4);

  await page.getByLabel("Controller family").selectOption("Hopper-1994");
  await expect(page.getByText("Create a synthetic project to begin.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm behavior" })).toHaveCount(0);
});

test("publishes a Hopper capsule through the gates", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Controller family").selectOption("Hopper-1994");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByText(/Hopper-1994: 3 synthetic sessions imported/)).toBeVisible();
  const confirmButtons = page.getByRole("button", { name: "Confirm behavior" });
  await expect(confirmButtons.first()).toBeVisible();
  const count = await confirmButtons.count();
  for (let index = 0; index < count; index += 1) {
    await confirmButtons.nth(index).click();
    await page.waitForTimeout(200);
  }
  await expect(page.getByText("Ready to prepare")).toBeVisible();
  await page.getByRole("button", { name: "Prepare encrypted capsule" }).click();
  await expect(page.getByText(/Encrypted capsule stored at fake:\/\//)).toBeVisible();
  const passport = page.getByRole("region", { name: "Protocol passport" });
  await expect(passport).toContainText("Hopper-1994");
  await expect(passport).toContainText("Storage anchored");
  await expect(passport).toContainText("5 confirmed");
});
