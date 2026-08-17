import { expect, test } from "@playwright/test";

test("mints an Agentic ID after the capsule is published onchain", async ({ page }) => {
  const publishHash = `0x${"ab".repeat(32)}`;
  const mintHash = `0x${"cd".repeat(32)}`;
  await page.addInitScript(({ publish, mint }) => {
    const sent: Array<{ to?: string }> = [];
    (window as unknown as { __sent: Array<{ to?: string }> }).__sent = sent;
    (window as unknown as { ethereum: unknown }).ethereum = {
      async request({ method, params }: { method: string; params?: unknown[] }) {
        if (method === "eth_requestAccounts") return ["0x0000000000000000000000000000000000000001"];
        if (method === "wallet_switchEthereumChain") return null;
        if (method === "eth_sendTransaction") {
          sent.push((params as Array<{ to?: string }>)[0]);
          return sent.length === 1 ? publish : mint;
        }
        throw new Error(`unexpected method ${method}`);
      },
    };
  }, { publish: publishHash, mint: mintHash });

  await page.goto("/");
  await page.getByRole("button", { name: "Create project" }).click();
  const confirmButtons = page.getByRole("button", { name: "Confirm behavior" });
  await expect(confirmButtons.first()).toBeVisible();
  const count = await confirmButtons.count();
  for (let index = 0; index < count; index += 1) {
    await confirmButtons.nth(index).click();
    await page.waitForTimeout(150);
  }
  await expect(page.getByText("Ready to prepare")).toBeVisible();
  await page.getByRole("button", { name: "Prepare encrypted capsule" }).click();
  await expect(page.getByText(/Encrypted capsule stored at fake:\/\//)).toBeVisible();
  await page.getByRole("button", { name: "Publish to configured 0G network" }).click();
  await expect(page.getByText(/Published on 0G/)).toBeVisible();

  const mintButton = page.getByRole("button", { name: "Mint Agentic ID" });
  await expect(mintButton).toBeEnabled();
  await mintButton.click();
  await expect(page.getByText("Agentic ID minted: the recovered protocol is now a transferable 0G agent.")).toBeVisible();
  const result = page.getByRole("region", { name: "Agentic ID result" });
  await expect(result.getByText(/View mint on Chainscan/)).toBeVisible();

  const targets = await page.evaluate(() => (window as unknown as { __sent?: Array<{ to?: string }> }).__sent?.map((tx) => tx.to));
  expect(targets?.[1]?.toLowerCase()).toBe("0x0000000000000000000000000000000000007857");
});

test("keeps Agentic ID minting gated until onchain publication", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Create project" }).click();
  const confirmButtons = page.getByRole("button", { name: "Confirm behavior" });
  await expect(confirmButtons.first()).toBeVisible();
  const count = await confirmButtons.count();
  for (let index = 0; index < count; index += 1) {
    await confirmButtons.nth(index).click();
    await page.waitForTimeout(150);
  }
  await page.getByRole("button", { name: "Prepare encrypted capsule" }).click();
  await expect(page.getByText(/Encrypted capsule stored at fake:\/\//)).toBeVisible();
  const mintButton = page.getByRole("button", { name: "Mint Agentic ID" });
  await expect(mintButton).toBeDisabled();
  await expect(page.getByText("Publish the capsule on 0G Chain to unlock Agentic ID minting.")).toBeVisible();
});
