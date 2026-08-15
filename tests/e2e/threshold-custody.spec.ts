import { expect, test } from "@playwright/test";

async function publishCapsule(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Create project" }).click();
  const confirmButtons = page.getByRole("button", { name: "Confirm behavior" });
  await expect(confirmButtons).toHaveCount(4);
  for (let index = 0; index < 4; index += 1) await confirmButtons.nth(index).click();
  await page.getByRole("button", { name: "Prepare encrypted capsule" }).click();
  await expect(page.getByText(/Encrypted capsule stored at fake:\/\//)).toBeVisible();
}

test("splits the recovery key and restores it after losing a holder", async ({ page }) => {
  const custody = page.getByRole("region", { name: "Threshold key custody" });
  await page.goto("/");
  await expect(custody).toContainText("No single browser is a single point of failure.");
  await expect(custody).toContainText("Publish an encrypted capsule to enable threshold custody.");

  await publishCapsule(page);
  await custody.getByRole("button", { name: /Split key into/ }).click();
  await expect(custody).toContainText("2-of-3");
  await expect(custody).toContainText("Holder 1");
  await expect(custody).toContainText("Holder 3");

  await custody.getByRole("button", { name: /Simulate lost holder/ }).click();
  const restored = page.getByRole("region", { name: "Custody restore result" });
  await expect(restored).toContainText("reconstructed the key");
  await expect(restored).toContainText("re-hashes to the anchored digest");
});

test("offers each share as a separate downloadable file", async ({ page }) => {
  await publishCapsule(page);
  const custody = page.getByRole("region", { name: "Threshold key custody" });
  await custody.getByRole("button", { name: /Split key into/ }).click();
  const download = page.waitForEvent("download");
  await custody.getByRole("button", { name: "Download share 1" }).click();
  expect((await download).suggestedFilename()).toBe("custody-share-1-of-3.json");
});
