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

test("recovers and decrypts the published capsule back out of storage", async ({ page }) => {
  const recovery = page.getByRole("region", { name: "Protocol recovery" });
  await page.goto("/");
  await expect(recovery).toContainText("Publish an encrypted capsule to enable recovery.");
  await expect(recovery).toContainText("no recovery key in this browser");

  await publishCapsule(page);
  await expect(recovery).toContainText("recovery key in this browser");

  await recovery.getByRole("button", { name: "Recover and decrypt capsule" }).click();
  const result = page.getByRole("region", { name: "Recovery result" });
  await expect(result).toContainText("Recovered plaintext re-hashes to the anchored digest.");
  await expect(result).toContainText("100%");
  await expect(result).toContainText("Recovered safe commands:");

  // The recovered digest must equal the anchored digest, proving a genuine round-trip.
  const digests = await result.locator("dd").allInnerTexts();
  expect(digests[0]).toBe(digests[1]);
  expect(digests[2]).toBe("4");
});

test("refuses to recover plaintext when the browser holds no recovery key", async ({ page }) => {
  await publishCapsule(page);
  // Simulate a different device or cleared storage: the ciphertext remains in 0G
  // Storage, but the AES key is gone, so plaintext must stay unrecoverable.
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith("blackbox-recovery-key:")) localStorage.removeItem(key);
    }
  });
  const recovery = page.getByRole("region", { name: "Protocol recovery" });
  await recovery.getByRole("button", { name: "Recover and decrypt capsule" }).click();
  await expect(recovery).toContainText("No recovery key for this capsule exists in this browser");
  await expect(page.getByRole("region", { name: "Recovery result" })).toHaveCount(0);
});

test("states the key custody limitation in the interface", async ({ page }) => {
  await page.goto("/");
  const recovery = page.getByRole("region", { name: "Protocol recovery" });
  await expect(recovery).toContainText("the AES recovery key never leaves this browser");
  await expect(recovery).toContainText("permanently unreadable");
  await expect(recovery).toContainText("Use threshold custody below to split the key across holders");
});
