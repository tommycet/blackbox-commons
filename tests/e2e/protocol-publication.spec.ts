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

  await page.getByRole("button", { name: "Publish to 0G mainnet" }).click();
  await expect(page.getByText(`Published on 0G mainnet: https://chainscan.0g.ai/tx/${txHash}`)).toBeVisible();
});
