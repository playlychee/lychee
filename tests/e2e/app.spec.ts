import { expect, test } from "@playwright/test";

test.describe("navigation", () => {
  test("primary nav reaches every core page", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("The fruit of");
    const nav = page.getByRole("navigation", { name: "Primary" });
    for (const [label, heading] of [
      ["Play", "The Genesis Machine"],
      ["Reward Pool", "One machine."],
      ["Activity", "Every pull leaves"],
      ["Fairness", "Chance should be"],
      ["Docs", "How Lychee"],
    ] as const) {
      await nav.getByRole("link", { name: label, exact: true }).click();
      await expect(page.getByRole("heading", { level: 1 })).toContainText(heading);
      await expect(nav.getByRole("link", { name: label, exact: true })).toHaveAttribute("aria-current", "page");
    }
  });

  test("footer links resolve", async ({ page, request }) => {
    await page.goto("/");
    const hrefs = await page.locator("footer a[href^='/']").evaluateAll((as) => [...new Set(as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!.split("#")[0]))]);
    for (const h of hrefs) expect((await request.get(h)).status(), h).toBe(200);
  });
});

test.describe("honest states", () => {
  test("protocol stats show an honest pre-launch state", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Pre-launch", { exact: true })).toBeVisible();
    await expect(page.getByText(/every count is zero/)).toBeVisible();
  });

  test("activity never shows demo pulls", async ({ page }) => {
    await page.goto("/activity");
    await expect(page.getByText(/No confirmed pulls exist yet/)).toBeVisible();
  });

  test("paid pulls are disabled", async ({ page }) => {
    await page.goto("/play");
    await expect(page.getByRole("button", { name: /Paid pull/ }).first()).toBeDisabled();
  });
});

test.describe("demo pull", () => {
  test("pull → reveal → verify, recorded only as demo", async ({ page }) => {
    await page.goto("/play");
    const status = page.locator("#pull-status-desktop");
    await expect(status).toContainText("Ready");
    await page.getByRole("button", { name: "Pull a demo capsule" }).last().click();
    const dialog = page.getByRole("dialog", { name: "Capsule result" });
    await expect(dialog).toBeVisible({ timeout: 15_000 });
    await expect(dialog.getByText("Demo result")).toBeVisible();
    await expect(dialog.getByText("Commitment verified")).toBeVisible();
    await expect(status).toContainText("Revealed");

    // No automatic second pull
    await page.waitForTimeout(1500);
    await expect(page.getByRole("complementary", { name: "Machines and recent results" }).getByRole("listitem")).toHaveCount(1);

    await dialog.getByRole("link", { name: "Verify pull" }).click();
    await expect(page).toHaveURL(/\/fairness\?pull=demo-/);
    await expect(page.getByText(/^Verified:/)).toBeVisible({ timeout: 10_000 });

    await page.goto("/portfolio");
    await expect(page.getByRole("cell", { name: /^demo-/ }).first()).toBeVisible();
  });

  test("return to machine resets without pulling again", async ({ page }) => {
    await page.goto("/play");
    await page.getByRole("button", { name: "Pull a demo capsule" }).last().click();
    const dialog = page.getByRole("dialog", { name: "Capsule result" });
    await expect(dialog).toBeVisible({ timeout: 15_000 });
    await dialog.getByRole("button", { name: "Return to machine" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator("#pull-status-desktop")).toContainText("Ready");
  });
});

test.describe("reward pool", () => {
  test("filters and search narrow the table", async ({ page }) => {
    await page.goto("/pool");
    const rows = page.locator("table tbody tr");
    await expect(rows).toHaveCount(14);
    await page.getByRole("button", { name: "Legendary", exact: true }).click();
    await expect(rows).toHaveCount(2);
    await page.getByRole("button", { name: "All rewards" }).click();
    await page.getByPlaceholder("Search token, symbol or address").fill("tail");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("TAIL");
    await page.getByPlaceholder("Search token, symbol or address").fill("zzzz");
    await expect(page.getByText("No rewards match that filter.")).toBeVisible();
  });

  test("sorting by chance toggles direction", async ({ page }) => {
    await page.goto("/pool");
    const header = page.getByRole("columnheader", { name: /Chance/ });
    await header.getByRole("button").click();
    await expect(header).toHaveAttribute("aria-sort", /descending|ascending/);
  });
});

test.describe("fairness verifier", () => {
  test("rejects malformed input", async ({ page }) => {
    await page.goto("/fairness");
    await page.getByPlaceholder(/transaction hash/).fill("hello");
    await page.getByRole("button", { name: "Verify", exact: true }).click();
    await expect(page.getByText(/Enter a demo pull ID \(demo-/)).toBeVisible();
  });

  test("explains unknown demo pulls", async ({ page }) => {
    await page.goto("/fairness?pull=demo-00000000-9");
    await expect(page.getByText(/isn't in this browser/)).toBeVisible();
  });
});

test.describe("wallet", () => {
  test("connect dialog opens and never asks for secrets", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Connect wallet" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Connect a wallet" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("never asks for a seed phrase");
    await expect(dialog).toContainText("99901");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });
});

test.describe("mobile @mobile", () => {
  test("menu opens and navigates; no horizontal overflow", async ({ page }) => {
    for (const path of ["/", "/play", "/pool", "/fairness", "/docs"]) {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
    await page.goto("/");
    await page.getByRole("button", { name: "Open menu" }).click();
    await page.getByRole("navigation", { name: "Mobile" }).getByRole("link", { name: /Fairness/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Chance should be");
  });

  test("machine and pull button come first on /play", async ({ page }) => {
    await page.goto("/play");
    const machine = await page.getByRole("img", { name: /Lychee capsule machine/ }).boundingBox();
    const button = await page.getByRole("button", { name: "Pull a demo capsule" }).first().boundingBox();
    expect(machine && button && machine.y < button.y).toBeTruthy();
    expect(button!.y).toBeLessThan(900);
  });
});
