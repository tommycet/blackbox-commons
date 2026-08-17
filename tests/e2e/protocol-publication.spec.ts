import { expect, test } from "@playwright/test";

test("confirms four transitions and stores an encrypted capsule", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Protocol archaeology")).toBeVisible();
  await expect(page.getByText("Gated", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByText(/candidates inferred/)).toBeVisible();

  const confirmButtons = page.getByRole("button", { name: "Confirm behavior" });
  await expect(confirmButtons).toHaveCount(4);
  for (let index = 0; index < 4; index += 1) await confirmButtons.nth(index).click();
  await expect(page.getByText("Ready to prepare")).toBeVisible();

  await page.getByRole("button", { name: "Prepare encrypted capsule" }).click();
  await expect(page.getByText(/Encrypted capsule stored at fake:\/\//)).toBeVisible();
  await expect(page.getByRole("region", { name: "Protocol passport" })).toContainText("One receipt for every trust boundary.");
  await expect(page.getByRole("region", { name: "Protocol passport" })).toContainText("Browser-only encryption");
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download protocol passport" }).click();
  expect((await downloadPromise).suggestedFilename()).toMatch(/^protocol-passport-[0-9a-f]{12}\.json$/);

  const storedKeys = await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("blackbox-recovery-key:")));
  expect(storedKeys).toHaveLength(1);
});

test("submits the prepared transaction through an injected wallet and records the receipt", async ({ page }) => {
  const txHash = `0x${"ab".repeat(32)}`;
  await page.addInitScript((hash) => {
    (window as unknown as { ethereum: unknown }).ethereum = {
      async request({ method }: { method: string }) {
        if (method === "eth_requestAccounts") return ["0x0000000000000000000000000000000000000001"];
        if (method === "wallet_switchEthereumChain") return null;
        if (method === "eth_sendTransaction") return hash;
        throw new Error(`unexpected method ${method}`);
      },
    };
  }, txHash);

  await page.goto("/");
  await page.getByRole("button", { name: "Create project" }).click();
  const confirmButtons = page.getByRole("button", { name: "Confirm behavior" });
  await expect(confirmButtons).toHaveCount(4);
  for (let index = 0; index < 4; index += 1) await confirmButtons.nth(index).click();
  await page.getByRole("button", { name: "Prepare encrypted capsule" }).click();
  await expect(page.getByText(/Encrypted capsule stored at/)).toBeVisible();

  await page.getByRole("button", { name: "Publish to configured 0G network" }).click();
  await expect(page.getByText(`Published on 0G: https://chainscan.0g.ai/tx/${txHash}`)).toBeVisible();
  await expect(page.getByRole("region", { name: "Protocol passport" })).toContainText("Onchain anchored");
});

test("lets a judge falsify the protocol without corrupting publication", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Create project" }).click();
  const console = page.getByRole("region", { name: "Falsification console" });
  await expect(console).toContainText("Confirm at least one transition to enable challenges.");

  const confirmButtons = page.getByRole("button", { name: "Confirm behavior" });
  await expect(confirmButtons).toHaveCount(4);
  for (let index = 0; index < 4; index += 1) await confirmButtons.nth(index).click();

  await console.getByRole("button", { name: "Duplicate a response" }).click();
  await expect(console).toContainText("Gates hold");
  await expect(console).toContainText("Publication stays open");

  await console.getByRole("button", { name: "Inject an unknown frame" }).click();
  await expect(console).toContainText("Publication blocked");
  await expect(console).toContainText("unconfirmed frame");

  await console.getByRole("button", { name: "Contradict one outcome" }).click();
  await expect(console.getByText("Publication blocked").first()).toBeVisible();

  await expect(page.getByText("Ready to prepare")).toBeVisible();
  await page.getByRole("button", { name: "Prepare encrypted capsule" }).click();
  await expect(page.getByText(/Encrypted capsule stored at fake:\/\//)).toBeVisible();
  await expect(page.getByRole("region", { name: "Protocol passport" })).toContainText("100% held-out accuracy");
});
