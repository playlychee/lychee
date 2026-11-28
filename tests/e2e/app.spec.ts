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

test.describe("live only", () => {
  test("no page mentions a demo", async ({ page }) => {
    for (const path of ["/", "/play", "/pool", "/activity", "/fairness", "/portfolio", "/docs", "/faq", "/about"]) {
      await page.goto(path);
      await expect(page.locator("body")).not.toContainText(/\bdemo\b/i);
    }
  });

  test("protocol stats read the live contract", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Live · onchain", { exact: true })).toBeVisible({ timeout: 20_000 });
  });

  test("the machine reads its live state and asks for a wallet", async ({ page }) => {
    await page.goto("/play");
    await expect(page.locator("main")).toContainText(/Opening soon|Open|Restocking|Paused/, { timeout: 20_000 });
    await expect(page.getByText("Connect a wallet to pull").filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /^Pull/ }).first()).toBeDisabled();
  });

  test("activity lists confirmed onchain pulls only", async ({ page }) => {
    await page.goto("/activity");
    await expect(page.getByRole("heading", { name: "Onchain · confirmed" })).toBeVisible();
    await expect(page.locator("main")).toContainText(/No pulls yet|Settled|Pending|Refunded/, { timeout: 20_000 });
  });
});

test.describe("reward pool", () => {
  test("filters and search narrow the table", async ({ page }) => {
    await page.goto("/pool");
    const rows = page.locator("table tbody tr");
    await expect(rows).toHaveCount(15);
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
    await expect(page.getByText(/Enter a pull number \(for example/)).toBeVisible();
  });

  test("explains pulls that don't exist", async ({ page }) => {
    await page.goto("/fairness?pull=999999999");
    await expect(page.getByText(/doesn't exist on the Lychee machine|RPC could not be reached/)).toBeVisible({ timeout: 20_000 });
  });
});

test.describe("wallet", () => {
  test("Reown connect modal opens and closes", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Connect wallet" }).first().click();
    const modal = page.getByRole("alertdialog");
    await expect(modal).toContainText("Connect Wallet", { timeout: 15_000 });
    await expect(modal.getByRole("link", { name: "Terms of Service" })).toHaveAttribute("href", /\/legal\/terms$/);
    await expect(modal.getByRole("link", { name: "UX by" })).toHaveAttribute("href", "https://reown.com");
    await page.keyboard.press("Escape");
    await expect(modal).toBeHidden();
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
    const button = await page.getByRole("button", { name: /^Pull/ }).first().boundingBox();
    expect(machine && button && machine.y < button.y).toBeTruthy();
    expect(button!.y).toBeLessThan(900);
  });
});
