/**
 * Full paid-pull flow against a local Anvil deployment. Run via `pnpm test:onchain`,
 * which starts Anvil, deploys, builds an isolated app and sets the env below.
 */
import { expect, test, type Page } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { createPublicClient, erc20Abi, http, parseAbi } from "viem";
import { injectedWalletScript } from "./wallet";

const RPC = process.env.E2E_ANVIL_RPC!;
const ACCOUNT = process.env.E2E_ACCOUNT!;
const MACHINE = process.env.E2E_MACHINE as `0x${string}`;
const pub = createPublicClient({ transport: http(RPC) });
const abi = parseAbi([
  "function pulls(uint256) view returns (address,uint8,uint8,uint32,uint64,uint16,uint16,uint96,uint256)",
  "function claimable(address,address) view returns (uint256)",
  "function nextPullId() view returns (uint256)",
  "function getRewards() view returns ((address token,uint8 rarity,bool active,uint32 capsules,uint128 amountPerPull)[])",
]);

function reveal() {
  const r = spawnSync("node", ["services/revealer/revealer.mjs", "--once"], { env: process.env, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`revealer failed: ${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

async function connect(page: Page) {
  await page.addInitScript(injectedWalletScript(RPC, ACCOUNT));
  await page.goto("/play");
  await page.getByRole("button", { name: "Connect wallet" }).first().click();
  // Reown AppKit modal lists EIP-6963 wallets, including the injected test wallet.
  await page.getByRole("alertdialog").getByRole("button", { name: /Lychee Test Wallet/ }).first().click();
  await expect(page.getByRole("alertdialog")).toBeHidden({ timeout: 15_000 });
}

async function startPull(page: Page) {
  const status = page.locator("#paid-status-desktop");
  await expect(status).toContainText("Ready", { timeout: 15_000 });
  await page.getByRole("button", { name: /^Pull · 0\.01 HYPE$/ }).last().click();
  const review = page.getByRole("group", { name: "Review paid pull" }).last();
  await expect(review).toContainText("Price (paid to the machine)");
  const confirm = review.getByRole("button", { name: "Confirm in wallet" });
  await expect(confirm).toBeDisabled(); // eligibility acknowledgement required
  await review.getByRole("checkbox").check();
  await confirm.click();
  await expect(status).toContainText("recorded. Waiting for the randomness reveal", { timeout: 20_000 });
}

test.describe.configure({ mode: "serial" });

test("paid pull settles onchain, reveals the real reward and can be claimed", async ({ page }) => {
  const before = await pub.readContract({ address: MACHINE, abi, functionName: "nextPullId" });
  await connect(page);
  await startPull(page);

  // The machine waits; nothing is revealed until the randomness provider settles.
  await expect(page.getByRole("dialog", { name: "Capsule result" })).toBeHidden();
  expect(reveal()).toContain('"msg":"revealed"');

  const dialog = page.getByRole("dialog", { name: "Capsule result" });
  await expect(dialog).toBeVisible({ timeout: 20_000 });
  await expect(dialog.getByText("Settled onchain")).toBeVisible();

  const pull = await pub.readContract({ address: MACHINE, abi, functionName: "pulls", args: [before] });
  expect(pull[1]).toBe(2); // Settled
  const rewards = await pub.readContract({ address: MACHINE, abi, functionName: "getRewards" });
  const token = rewards[Number(pull[8])].token;
  const owedBefore = await pub.readContract({ address: MACHINE, abi, functionName: "claimable", args: [ACCOUNT as `0x${string}`, token] });
  expect(owedBefore).toBeGreaterThan(0n);
  const balBefore = await pub.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [ACCOUNT as `0x${string}`] });

  await dialog.getByRole("button", { name: /^Claim / }).click();
  await expect(dialog.getByText("Claimed", { exact: true })).toBeVisible({ timeout: 20_000 });
  expect(await pub.readContract({ address: MACHINE, abi, functionName: "claimable", args: [ACCOUNT as `0x${string}`, token] })).toBe(0n);
  const balAfter = await pub.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [ACCOUNT as `0x${string}`] });
  expect(balAfter - balBefore).toBe(owedBefore);

  await dialog.getByRole("button", { name: "Return to machine" }).click();
  await expect(page.locator("#paid-status-desktop")).toContainText("Ready");
});

test("an unsettled pull becomes refundable after the timeout", async ({ page }) => {
  const id = await pub.readContract({ address: MACHINE, abi, functionName: "nextPullId" });
  await connect(page);
  await startPull(page);
  // Advance chain time past the 5-minute settlement timeout without revealing.
  await pub.request({ method: "evm_increaseTime" as never, params: [310] as never });
  await pub.request({ method: "evm_mine" as never, params: [] as never });
  const reclaim = page.getByRole("button", { name: /Reclaim 0\.01 HYPE/ }).last();
  await expect(reclaim).toBeVisible({ timeout: 20_000 });
  await reclaim.click();
  await expect.poll(async () => (await pub.readContract({ address: MACHINE, abi, functionName: "pulls", args: [id] }))[1], { timeout: 20_000 }).toBe(3); // Refunded
  // The chain advances past the refunded slot without blocking later pulls.
  expect(reveal()).toContain('"delivered":false');
});

test("live stats and activity come from onchain events", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Live · onchain")).toBeVisible({ timeout: 15_000 });
  await page.goto("/activity");
  await expect(page.getByRole("cell", { name: "Settled" }).first()).toBeVisible({ timeout: 15_000 });
});

test("portfolio shows the connected wallet's confirmed pulls", async ({ page }) => {
  await page.addInitScript(injectedWalletScript(RPC, ACCOUNT));
  await page.goto("/portfolio");
  await page.getByRole("button", { name: "Connect wallet" }).last().click();
  await page.getByRole("alertdialog").getByRole("button", { name: /Lychee Test Wallet/ }).first().click();
  await expect(page.getByText("Claimable rewards")).toBeVisible();
  await expect(page.getByRole("cell", { name: "Settled" }).first()).toBeVisible({ timeout: 15_000 });
});
