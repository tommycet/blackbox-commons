import { expect, test } from "@playwright/test";

test("shows a hashed, non-authoritative Compute attestation", async ({ page }) => {
  await page.goto("/");
  const compute = page.getByRole("region", { name: "Compute attestation" });
  await expect(compute).toContainText("The model narrates. It never decides.");
  await expect(compute).toContainText("Infer candidate transitions to enable a Compute attestation.");

  await page.getByRole("button", { name: "Create project" }).click();
  await compute.getByRole("button", { name: "Request Compute attestation" }).click();

  const result = page.getByRole("region", { name: "Attestation result" });
  await expect(result).toContainText("deterministic fallback (no Compute credential)");
  await expect(result).toContainText("never");

  // Prompt and response digests must be real 64-hex values, truncated for display.
  const values = await result.locator("dd").allInnerTexts();
  expect(values[1]).toMatch(/^[0-9a-f]{16}…$/);
  expect(values[2]).toMatch(/^[0-9a-f]{16}…$/);
  await expect(result).toContainText("Accepted probe suggestions: none");
});

test("keeps publication gates independent of Compute output", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Create project" }).click();
  const compute = page.getByRole("region", { name: "Compute attestation" });
  await compute.getByRole("button", { name: "Request Compute attestation" }).click();
  await expect(page.getByRole("region", { name: "Attestation result" })).toBeVisible();

  // An attestation alone must never unlock publication.
  await expect(page.getByText("Gated", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Prepare encrypted capsule" })).toBeDisabled();

  const confirmButtons = page.getByRole("button", { name: "Confirm behavior" });
  for (let index = 0; index < 4; index += 1) await confirmButtons.nth(index).click();
  await expect(page.getByText("Ready to prepare")).toBeVisible();
});
