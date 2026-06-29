import { expect, test, type Page } from "@playwright/test";

const appRoot = (process.env.PLAYWRIGHT_BASE_URL || "http://14.0.47.20/web/").replace(/\/?$/, "/");
const appBasePath = new URL(appRoot).pathname.replace(/\/$/, "");

const workbenchRoutes = [
  "generate",
  "backtest",
  "live",
  "review",
  "system",
  "settings",
  "workflow",
] as const;

const blockingErrorPatterns = [
  /failed to fetch/i,
  /dynamically imported module/i,
  /err_content_length_mismatch/i,
  /err_incomplete_chunked_encoding/i,
  /gateway request failed/i,
  /response format is invalid/i,
];

type RouteDiagnostics = {
  pageErrors: string[];
  consoleErrors: string[];
  requestFailures: string[];
};

const authKeys = {
  authFlag: "dc.web.auth.ok.v3",
  authSession: "dc.web.auth.session.v3",
  authPermission: "dc.web.auth.permission.v1",
} as const;

const injectedSession = {
  user_id: "playwright-admin",
  user_name: "playwright-admin",
  name: "Playwright Admin",
  client_type: "Manager",
  token: "playwright-session",
  sid: "playwright-session",
  create_time: Date.now(),
  kol_flag: "0",
};

const injectedPermission = {
  ...injectedSession,
  roles: [{ id: "admin", roleName: "Admin" }],
  modules: [
    { id: "generate", moduleName: "generate" },
    { id: "backtest", moduleName: "backtest" },
    { id: "live", moduleName: "live" },
    { id: "review", moduleName: "review" },
    { id: "system", moduleName: "system" },
    { id: "settings", moduleName: "settings" },
    { id: "workflow", moduleName: "workflow" },
  ],
  actions: [],
  role_ids: ["admin"],
  module_ids: ["generate", "backtest", "live", "review", "system", "settings", "workflow"],
  action_ids: [],
};

const realLoginUsername = process.env.PLAYWRIGHT_LOGIN_USERNAME || "";
const realLoginPassword = process.env.PLAYWRIGHT_LOGIN_PASSWORD || "";

async function openLoginPage(page: Page) {
  await openAppRoot(page);
  await expect(page.locator(".login")).toBeVisible();
}

async function openWorkbench(page: Page) {
  await injectWorkbenchSession(page);
  await openAppRoot(page);
  await page.waitForURL(/\/web\/(generate|backtest|live|review|system|settings|workflow)(\?.*)?$/, {
    timeout: 30_000,
  });
  await expect(page.locator(".app-shell")).toBeVisible();
}

async function injectWorkbenchSession(page: Page) {
  await page.addInitScript(
    ({ keys, session, permission }) => {
      sessionStorage.setItem(keys.authFlag, "1");
      sessionStorage.setItem(keys.authSession, JSON.stringify(session));
      sessionStorage.setItem(keys.authPermission, JSON.stringify(permission));
    },
    {
      keys: authKeys,
      session: injectedSession,
      permission: injectedPermission,
    },
  );
}

async function loginWithCredentials(page: Page) {
  let lastError = "login did not complete";
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    await openLoginPage(page);
    await page.locator(".login input").nth(0).fill(realLoginUsername);
    await page.locator(".login input").nth(1).fill(realLoginPassword);
    await page.locator(".login button[type='submit']").click();
    try {
      await page.waitForURL(/\/web\/(generate|backtest|live|review|system|settings|workflow)(\?.*)?$/, {
        timeout: 15_000,
      });
      await expect(page.locator(".app-shell")).toBeVisible();
      return;
    } catch (error) {
      const bodies = await page.locator(".wb-modal-body").allTextContents().catch(() => []);
      const combined = bodies.join("\n").trim();
      if (combined) {
        lastError = combined;
      } else if (error instanceof Error) {
        lastError = error.message;
      } else {
        lastError = String(error);
      }
      const footerClose = page.locator(".wb-modal-footer .btn").last();
      const iconClose = page.locator(".wb-modal-close").first();
      if (await footerClose.count()) {
        await footerClose.click().catch(() => undefined);
      } else if (await iconClose.count()) {
        await iconClose.click().catch(() => undefined);
      }
      if (attempt < 3) {
        await page.waitForTimeout(1_500);
      }
    }
  }
  throw new Error(lastError);
}

async function openAppRoot(page: Page) {
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      await page.goto(appRoot, { waitUntil: "domcontentloaded", timeout: 30_000 });
      return;
    } catch (error) {
      lastError = error;
      if (attempt === 4) {
        break;
      }
      await page.waitForTimeout(2_000);
    }
  }
  throw lastError;
}

async function waitForRouteReady(page: Page, route: string) {
  await page.goto(new URL(`${route}`, appRoot).toString(), {
    waitUntil: "domcontentloaded",
    timeout: 30_000,
  });
  await page.waitForURL(new RegExp(`\\/web\\/${route}(\\?.*)?$`), { timeout: 30_000 });
  await expect(page.locator(".app-shell")).toBeVisible();
  await expect(page.locator(".page-top")).toBeVisible();
  await expect
    .poll(async () => await page.locator(".page-loading-overlay:visible").count(), {
      timeout: 30_000,
    })
    .toBe(0);
  await page.waitForTimeout(3000);
}

async function openWorkbenchRoute(page: Page, route: string) {
  await injectWorkbenchSession(page);
  await waitForRouteReady(page, route);
}

function hasBlockingError(values: string[]) {
  return values.some((value) => blockingErrorPatterns.some((pattern) => pattern.test(value)));
}

function blockingDiagnostics(values: string[]) {
  return values.filter((value) => blockingErrorPatterns.some((pattern) => pattern.test(value)));
}

async function assertNoBlockingModal(page: Page) {
  const modal = page.locator(".wb-modal-mask");
  const count = await modal.count();
  if (count === 0) {
    return;
  }
  const bodies = await page.locator(".wb-modal-body").allTextContents();
  const combined = bodies.join("\n").trim();
  expect(combined).not.toMatch(/failed to fetch|gateway request failed|response format is invalid/i);
}

test.describe("Workbench Smoke", () => {
  test("login page renders", async ({ page }) => {
    const diagnostics: RouteDiagnostics = {
      pageErrors: [],
      consoleErrors: [],
      requestFailures: [],
    };
    page.on("pageerror", (error) => diagnostics.pageErrors.push(String(error)));
    page.on("console", (message) => {
      if (message.type() === "error") {
        diagnostics.consoleErrors.push(message.text());
      }
    });
    page.on("requestfailed", (request) => {
      diagnostics.requestFailures.push(`${request.method()} ${request.url()} :: ${request.failure()?.errorText || "unknown"}`);
    });

    await openLoginPage(page);
    await expect(page.locator(".login input")).toHaveCount(2);
    await expect(page.locator(".login button[type='submit']")).toBeVisible();
    expect(hasBlockingError(diagnostics.pageErrors), blockingDiagnostics(diagnostics.pageErrors).join("\n")).toBeFalsy();
    expect(hasBlockingError(diagnostics.consoleErrors), blockingDiagnostics(diagnostics.consoleErrors).join("\n")).toBeFalsy();
  });

  test("workbench shell loads with injected readonly session", async ({ page }) => {
    const diagnostics: RouteDiagnostics = {
      pageErrors: [],
      consoleErrors: [],
      requestFailures: [],
    };
    page.on("pageerror", (error) => diagnostics.pageErrors.push(String(error)));
    page.on("console", (message) => {
      if (message.type() === "error") {
        diagnostics.consoleErrors.push(message.text());
      }
    });
    page.on("requestfailed", (request) => {
      diagnostics.requestFailures.push(`${request.method()} ${request.url()} :: ${request.failure()?.errorText || "unknown"}`);
    });

    await openWorkbench(page);
    await assertNoBlockingModal(page);
    const shellText = (await page.locator(".app-shell").textContent()) || "";
    expect(shellText.length).toBeGreaterThan(50);
    expect(hasBlockingError(diagnostics.pageErrors), blockingDiagnostics(diagnostics.pageErrors).join("\n")).toBeFalsy();
    expect(hasBlockingError(diagnostics.consoleErrors), blockingDiagnostics(diagnostics.consoleErrors).join("\n")).toBeFalsy();
    expect(hasBlockingError(diagnostics.requestFailures), blockingDiagnostics(diagnostics.requestFailures).join("\n")).toBeFalsy();
  });

  test("real login works without blocking errors", async ({ page }) => {
    test.skip(!realLoginUsername || !realLoginPassword, "real login credentials not provided");
    const diagnostics: RouteDiagnostics = {
      pageErrors: [],
      consoleErrors: [],
      requestFailures: [],
    };
    page.on("pageerror", (error) => diagnostics.pageErrors.push(String(error)));
    page.on("console", (message) => {
      if (message.type() === "error") {
        diagnostics.consoleErrors.push(message.text());
      }
    });
    page.on("requestfailed", (request) => {
      diagnostics.requestFailures.push(`${request.method()} ${request.url()} :: ${request.failure()?.errorText || "unknown"}`);
    });

    await loginWithCredentials(page);
    await assertNoBlockingModal(page);
    expect(hasBlockingError(diagnostics.pageErrors), blockingDiagnostics(diagnostics.pageErrors).join("\n")).toBeFalsy();
    expect(hasBlockingError(diagnostics.consoleErrors), blockingDiagnostics(diagnostics.consoleErrors).join("\n")).toBeFalsy();
    expect(hasBlockingError(diagnostics.requestFailures), blockingDiagnostics(diagnostics.requestFailures).join("\n")).toBeFalsy();
  });

  for (const route of workbenchRoutes) {
    test(`route ${route} renders without blocking errors`, async ({ page }) => {
      const diagnostics: RouteDiagnostics = {
        pageErrors: [],
        consoleErrors: [],
        requestFailures: [],
      };
      page.on("pageerror", (error) => diagnostics.pageErrors.push(String(error)));
      page.on("console", (message) => {
        if (message.type() === "error") {
          diagnostics.consoleErrors.push(message.text());
        }
      });
      page.on("requestfailed", (request) => {
        diagnostics.requestFailures.push(`${request.method()} ${request.url()} :: ${request.failure()?.errorText || "unknown"}`);
      });

      await openWorkbenchRoute(page, route);
      await assertNoBlockingModal(page);

      const mainText = ((await page.locator("main").textContent()) || "").trim();
      expect(mainText.length).toBeGreaterThan(80);
      expect(hasBlockingError(diagnostics.pageErrors), blockingDiagnostics(diagnostics.pageErrors).join("\n")).toBeFalsy();
      expect(hasBlockingError(diagnostics.consoleErrors), blockingDiagnostics(diagnostics.consoleErrors).join("\n")).toBeFalsy();
      expect(hasBlockingError(diagnostics.requestFailures), blockingDiagnostics(diagnostics.requestFailures).join("\n")).toBeFalsy();
    });
  }

  test("backtest page aligns default query date with server date", async ({ page }) => {
    const serverDate = "2026-06-29";
    const seenDates: Array<{ method: string; dateFrom: string; dateTo: string }> = [];
    let backtestCalls = 0;

    await page.route("**/gw/**", async (route) => {
      const request = route.request();
      const payload = JSON.parse(request.postData() || "{}");
      const method = String(payload?.method ?? "");
      const content = (payload?.content ?? {}) as Record<string, unknown>;
      const dateFrom = String(content.dateFrom ?? "");
      const dateTo = String(content.dateTo ?? "");
      if (dateFrom || dateTo) {
        seenDates.push({ method, dateFrom, dateTo });
      }

      let body: Record<string, unknown>;
      if (method === "dc.ind.kline.supported.texts.query") {
        body = {
          code: 0,
          msg: "success",
          data: {
            supportedTexts: ["15m", "1h"],
            defaultText: "15m",
          },
        };
      } else if (method === "dc.sim.workbench.backtest.list.query") {
        backtestCalls += 1;
        body = {
          code: 0,
          msg: "success",
          data: {
            date: serverDate,
            dateFrom,
            dateTo,
            page: 1,
            pageSize: 20,
            history: true,
            serverTime: `${serverDate} 22:58:34`,
            items:
              backtestCalls >= 2
                ? [
                    {
                      backtestTaskId: "bt_1",
                      strategyName: "demo_strategy",
                      strategyVersion: "v1",
                      status: "SUCCESS",
                      statusCode: "SUCCESS",
                      createTime: `${serverDate} 10:00:00`,
                      updateTime: `${serverDate} 10:10:00`,
                      payloadSummary: {
                        symbol: "TRXUSDT",
                        text: "15m",
                        beginDate: "2025-06-30",
                        endDate: serverDate,
                      },
                      summary: { resultCount: 1 },
                      report: { resultCount: 1 },
                      publish: {},
                    },
                  ]
                : [],
            total: backtestCalls >= 2 ? 1 : 0,
            summary: {
              total: backtestCalls >= 2 ? 1 : 0,
              success: backtestCalls >= 2 ? 1 : 0,
              running: 0,
              suspended: 0,
              failed: 0,
            },
          },
        };
      } else if (method === "dc.sim.workbench.publish.record.list.query") {
        body = {
          code: 0,
          msg: "success",
          data: {
            date: serverDate,
            dateFrom,
            dateTo,
            page: 1,
            pageSize: 20,
            history: true,
            items: [],
            total: 0,
          },
        };
      } else {
        body = {
          code: 0,
          msg: "success",
          data: {},
        };
      }

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    });

    await openWorkbenchRoute(page, "backtest");

    await expect
      .poll(async () => await page.locator(".metric .num").first().textContent(), {
        timeout: 15_000,
      })
      .toBe("1");

    const dateValues = await page.locator("input[type='date']").evaluateAll((nodes) => nodes.map((node) => (node as HTMLInputElement).value));
    expect(dateValues[2]).toBe(serverDate);
    expect(dateValues[3]).toBe(serverDate);

    const backtestDateCalls = seenDates.filter((item) => item.method === "dc.sim.workbench.backtest.list.query");
    expect(backtestDateCalls.length).toBeGreaterThanOrEqual(2);
    expect(backtestDateCalls[backtestDateCalls.length - 1]).toEqual({
      method: "dc.sim.workbench.backtest.list.query",
      dateFrom: serverDate,
      dateTo: serverDate,
    });
  });
});
