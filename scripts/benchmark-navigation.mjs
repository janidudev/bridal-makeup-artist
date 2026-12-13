// Run after pnpm build. The app connects to a fresh, loopback-only PostgreSQL cluster.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import postgres from "postgres";

const seedDirectory = new URL("../src/lib/", import.meta.url).href;
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (
      context.parentURL?.startsWith(seedDirectory) &&
      /^\.\/[a-z-]+$/.test(specifier)
    )
      return next(specifier + ".ts", context);
    return next(specifier, context);
  },
});
const { seed } = await import("../src/lib/seed.ts");
const { addDays, dayOf, instant } = await import("../src/lib/time.ts");
const { newAppointment, saveBooking, acceptEnquiry } =
  await import("../src/lib/commands.ts");
const { snapshot, blankAddress } = await import("../src/lib/model.ts");
hooks.deregister();

const port = Number(process.env.BRIDAL_BENCH_PORT ?? 3129);
const base = "http://127.0.0.1:" + port;
const historical = Number(process.env.BRIDAL_BENCH_ROWS ?? 1000);
const samples = Number(process.env.BRIDAL_BENCH_SAMPLES ?? 5);
assert.ok(
  Number.isInteger(historical) && historical >= 1 && historical <= 10_000,
);
assert.ok(Number.isInteger(samples) && samples >= 2 && samples <= 25);
const network = process.env.BRIDAL_BENCH_NETWORK ?? "loopback";
assert.ok(["loopback", "mobile"].includes(network));
const rowMarker = network === "mobile" ? ".mobile-record" : "table tbody tr";

const email = "owner@benchmark.invalid";
const password = randomUUID();
const workspace = seed();
const pgBin = process.env.BRIDAL_BENCH_POSTGRES_BIN;
const pgCommand = (name) =>
  pgBin
    ? path.join(pgBin, name + (process.platform === "win32" ? ".exe" : ""))
    : name;
const fixture = await mkdtemp(path.join(tmpdir(), "bridal-benchmark-db-"));
const pgData = path.join(fixture, "data");
const pgLog = path.join(fixture, "postgres.log");
let connection;
let pgStarted = false;
let databaseUrl;
const db = {
  exec: (statement) => connection.unsafe(statement).simple(),
  query: (statement, params = []) =>
    connection.unsafe(
      statement,
      params.map((value) =>
        value !== null && typeof value === "object"
          ? connection.json(value)
          : value,
      ),
    ),
};

async function startDatabase() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.on("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port: pgPort } = server.address();
  await new Promise((resolve) => server.close(resolve));
  const password = randomUUID();
  const passwordFile = path.join(fixture, "password");
  await writeFile(passwordFile, password, { mode: 0o600 });
  execFileSync(
    pgCommand("initdb"),
    [
      "-D",
      pgData,
      "--username=postgres",
      "--auth=scram-sha-256",
      "--encoding=UTF8",
      "--pwfile=" + passwordFile,
    ],
    { stdio: "pipe", windowsHide: true },
  );
  await rm(passwordFile);
  execFileSync(
    pgCommand("pg_ctl"),
    [
      "-D",
      pgData,
      "-l",
      pgLog,
      "-o",
      "-h 127.0.0.1 -p " + pgPort,
      "-w",
      "start",
    ],
    { stdio: "ignore", windowsHide: true, timeout: 30_000 },
  );
  pgStarted = true;
  databaseUrl =
    "postgres://postgres:" + password + "@127.0.0.1:" + pgPort + "/postgres";
  connection = postgres(databaseUrl, { max: 1, prepare: false });
}
let app;
let browser;
let appOutput = "";
const routes = {
  Overview: ["/admin", ".studio-metric-value"],
  Enquiries: ["/admin/enquiries", rowMarker],
  Bookings: ["/admin/bookings", rowMarker],
  Calendar: ["/admin/calendar", ".studio-calendar-toolbar"],
  Customers: ["/admin/customers", rowMarker],
  Services: ["/admin/services", rowMarker],
  Availability: ["/admin/availability", "button:has-text('Save settings')"],
  Website: ["/admin/website", "button:has-text('Publish')"],
  Settings: ["/admin/settings", "button:has-text('Save settings')"],
  Notifications: ["/admin/notifications", "h1:has-text('Notifications')"],
};

const percentile = (values, p) => {
  const sorted = values.toSorted((a, b) => a - b);
  return Math.round(sorted[Math.ceil(p * sorted.length) - 1] * 10) / 10;
};
const summarize = (values) => ({
  p50: percentile(values, 0.5),
  p95: percentile(values, 0.95),
  n: values.length,
});

async function prepareDatabase() {
  const migrations = new URL("../database/migrations/", import.meta.url);
  for (const filename of (await readdir(migrations))
    .filter((name) => name.endsWith(".sql"))
    .sort())
    await db.exec(await readFile(new URL(filename, migrations), "utf8"));
  const owner = randomUUID();
  await db.query("insert into studio.artists(auth_user_id) values ($1)", [
    owner,
  ]);
  await db.query(
    "insert into studio.auth_users(id,name,email,email_verified) values ($1,'Benchmark owner',$2,true)",
    [owner, email],
  );
  await db.query(
    "insert into studio.auth_accounts(id,account_id,provider_id,user_id,password) values ($1,$2,'credential',$2,$3)",
    [randomUUID(), owner, await hashPassword(password)],
  );
  await db.query(
    "insert into studio.business(id,settings,website) values (1,$1,$2)",
    [workspace.settings, workspace.website],
  );
  for (const customer of workspace.customers)
    await db.query("insert into studio.customers(id,data) values ($1,$2)", [
      customer.id,
      customer,
    ]);
  for (const [position, service] of workspace.services.entries())
    await db.query(
      "insert into studio.services(id,data,position) values ($1,$2,$3)",
      [service.id, service, position],
    );
  for (const kind of ["enquiries", "bookings"]) {
    for (const [position, item] of workspace[kind].entries())
      await db.query(
        "insert into studio.appointments(id,kind,position,customer_id,starts_at,status,data,created_at) values ($1,$2,$3,$4,$5,$6,$7,$8)",
        [
          item.id,
          kind,
          position,
          item.customerId,
          item.start,
          item.status,
          item,
          item.created,
        ],
      );
  }
  await db.query(
    `insert into studio.appointments(id,kind,position,customer_id,starts_at,status,data,created_at)
    select 'history-' || n, 'bookings', 20+n, customer_id, stamp, 'Completed',
      data || jsonb_build_object(
        'id','history-' || n,'reference','BH' || lpad(n::text, 5, '0'),
        'start',stamp,'day',stamp::date,'status','Completed','created',stamp,
        'activity',jsonb_set(data->'activity','{0,id}',to_jsonb('bench-' || lpad(n::text, 5, '0')))
      ),
      stamp
    from studio.appointments cross join generate_series(1,$1::int) n
    cross join lateral (select now() - (370+n)*interval '1 day' stamp) t
    where id='booking-6'`,
    [historical],
  );
  await db.exec("analyze studio.appointments");
}

async function connect() {
  const context = await browser.newContext({
    viewport:
      network === "mobile"
        ? { width: 390, height: 844 }
        : { width: 1440, height: 900 },
  });
  const page = await context.newPage();
  if (network === "mobile") {
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 80,
      downloadThroughput: 200_000,
      uploadThroughput: 93_750,
    });
  }
  const start = performance.now();
  const signedIn = await context.request.post(base + "/api/auth/sign-in", {
    headers: { Origin: base },
    form: { email, password },
    maxRedirects: 0,
  });
  const location = new URL(signedIn.headers().location, base);
  assert.equal(
    location.pathname,
    "/admin",
    "Fixture sign-in returned " + location.pathname + location.search,
  );
  return { page, context, signInMs: Math.round(performance.now() - start) };
}

async function measureBrowser(page) {
  const clicks = {};
  const browserClicks = {};
  const resourceCounts = {};
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  await page.addInitScript(() => {
    window.benchmarkLongTasks = [];
    new PerformanceObserver(({ getEntries }) => {
      window.benchmarkLongTasks.push(
        ...getEntries().map(({ duration }) => duration),
      );
    }).observe({ type: "longtask", buffered: true });
  });
  const initial = performance.now();
  await page.goto(base + "/admin");
  await page.locator(routes.Overview[1]).first().waitFor();
  const documentLoad = await page.evaluate(() => {
    const [entry] = performance.getEntriesByType("navigation");
    const resources = performance.getEntriesByType("resource");
    return {
      ttfb: Math.round(entry.responseStart),
      dcl: Math.round(entry.domContentLoadedEventEnd),
      jsBytes: resources
        .filter((item) => new URL(item.name).pathname.endsWith(".js"))
        .reduce((sum, item) => sum + item.encodedBodySize, 0),
      resources: resources.length,
      longTasks: window.benchmarkLongTasks.length,
      blockingMs: Math.round(
        window.benchmarkLongTasks.reduce(
          (sum, duration) => sum + Math.max(0, duration - 50),
          0,
        ),
      ),
    };
  });
  const { metrics } = await cdp.send("Performance.getMetrics");
  documentLoad.scriptMs = Math.round(
    1000 * metrics.find(({ name }) => name === "ScriptDuration").value,
  );
  documentLoad.visible = Math.round(performance.now() - initial);
  const shell = page.locator("a.studio-brand");
  await shell.evaluate((el) => {
    el.dataset.benchmarkPersistent = "1";
  });
  for (let iteration = 0; iteration < samples; iteration++) {
    for (const name of [...Object.keys(routes).slice(1), "Overview"]) {
      const [path, marker] = routes[name];
      const active = iteration ? "repeat" : "first";
      await page.evaluate(() => performance.clearResourceTimings());
      if (network === "mobile" && name !== "Notifications") {
        await page.getByRole("button", { name: "Open navigation" }).click();
      }
      const link =
        name === "Notifications"
          ? page.locator('header a[href="/admin/notifications"]').first()
          : page.locator(`nav a[href="${path}"]`).first();
      await page.evaluate(
        ({ path, marker, name }) => {
          window.benchmarkPaint = undefined;
          document.addEventListener(
            "click",
            () => {
              const clicked = performance.now();
              function check() {
                const title = document.querySelector("main h1");
                const rendered = document.querySelector(marker);
                if (
                  location.pathname === path &&
                  title &&
                  rendered?.getClientRects().length &&
                  (title.getAttribute("aria-label") ??
                    title.textContent.trim()) === name
                ) {
                  requestAnimationFrame(() => {
                    window.benchmarkPaint = performance.now() - clicked;
                  });
                } else if (performance.now() - clicked < 4000)
                  requestAnimationFrame(check);
              }
              requestAnimationFrame(check);
            },
            { once: true, capture: true },
          );
        },
        {
          path,
          marker: marker.includes(":has-text(") ? "main h1" : marker,
          name,
        },
      );
      const start = performance.now();
      await link.click();
      await page.waitForURL(base + path);
      await page.locator(marker).first().waitFor();
      (clicks[name] ??= { first: [], repeat: [] })[active].push(
        performance.now() - start,
      );
      const paint = await page.evaluate(
        () =>
          new Promise((resolve) => {
            requestAnimationFrame(() =>
              requestAnimationFrame(() => resolve(window.benchmarkPaint)),
            );
          }),
      );
      if (paint !== undefined)
        (browserClicks[name] ??= { first: [], repeat: [] })[active].push(paint);
      const resources = await page.evaluate(() =>
        performance.getEntriesByType("resource").map((item) => ({
          path: new URL(item.name).pathname,
          size: item.encodedBodySize,
        })),
      );
      (resourceCounts[name] ??= []).push({
        workspace: resources.filter((x) => x.path === "/api/workspace").length,
        workspaceBytes: resources
          .filter((x) => x.path === "/api/workspace")
          .reduce((total, x) => total + x.size, 0),
        requests: resources.length,
      });
      assert.equal(
        await shell.getAttribute("data-benchmark-persistent"),
        "1",
        "Navigation replaced the persistent shell",
      );
    }
  }
  return {
    documentLoad,
    navigation: Object.fromEntries(
      Object.entries(clicks).map(([name, times]) => [
        name,
        {
          first: Math.round(times.first[0]),
          repeat: summarize(times.repeat),
          browserPaintRepeat: browserClicks[name]?.repeat.length
            ? summarize(browserClicks[name].repeat)
            : undefined,
          requests: summarize(resourceCounts[name].map((x) => x.requests)),
          workspace: resourceCounts[name].reduce(
            (total, x) => total + x.workspace,
            0,
          ),
          workspaceBytes: resourceCounts[name].reduce(
            (total, x) => total + x.workspaceBytes,
            0,
          ),
        },
      ]),
    ),
  };
}

async function measureApi(request) {
  const day = addDays(dayOf(Date.now(), workspace.settings.timezone), 35);
  const endpoints = {
    publicStudio: ["/api/studio"],
    shell: ["/api/admin/shell"],
    notifications: ["/api/admin/notifications?summary=1"],
    bookings: [
      "/api/admin/appointments/bookings",
      "POST",
      {
        search: "",
        status: "",
        from: "",
        to: "",
        month: "",
        scope: "",
        sort: "",
        direction: "asc",
        page: 1,
      },
    ],
    customers: [
      "/api/admin/directory/customers",
      "POST",
      {
        search: "Grace",
        filter: "",
        page: 1,
        sort: "",
        direction: "asc",
      },
    ],
    workspace: ["/api/workspace"],
    availability: [
      "/api/enquiry",
      "PUT",
      {
        day,
        quantities: { event: 1 },
        location: "Salon",
        address: {
          venue: "",
          street: "",
          suburb: "",
          postcode: "",
          instructions: "",
        },
      },
    ],
    monthAvailability: [
      "/api/enquiry",
      "PUT",
      {
        day: day.slice(0, 7) + "-01",
        month: true,
        quantities: { event: 1 },
        location: "Salon",
        address: blankAddress,
      },
    ],
    dashboard: ["/api/admin/schedule/dashboard"],
    calendar: [
      "/api/admin/schedule/calendar?month=" +
        dayOf(Date.now(), workspace.settings.timezone).slice(0, 7),
    ],
  };
  const results = {};
  for (const [name, [endpoint, method = "GET", data]] of Object.entries(
    endpoints,
  )) {
    const durations = [];
    let bytes;
    let status;
    for (let i = 0; i < samples; i++) {
      const start = performance.now();
      const response = await request.fetch(base + endpoint, {
        method,
        data,
        headers: { Origin: base },
      });
      bytes = (await response.body()).byteLength;
      status = response.status();
      durations.push(performance.now() - start);
    }
    results[name] = { ...summarize(durations), bytes, status };
  }
  return results;
}

async function measureDatabase() {
  const sql = {
    session:
      "select s.user_id from studio.auth_sessions s join studio.auth_users u on u.id=s.user_id where token='missing-fixture-token'",
    legacyHistory:
      "select jsonb_agg(data order by position) from studio.appointments where kind='bookings'",
    window:
      "select id from studio.appointments where starts_at>=now()-interval '7 days' and starts_at<now()+interval '31 days'",
  };
  const results = {};
  for (const [name, query] of Object.entries(sql)) {
    const values = [];
    for (let i = 0; i < samples; i++) {
      const [row] = await db.query("explain (analyze, format json) " + query);
      values.push(row["QUERY PLAN"][0]["Execution Time"]);
    }
    results[name] = summarize(values);
  }
  return results;
}

async function measureInteractions(page) {
  if (network !== "loopback") return {};
  const result = {};
  const mark = async (name, action) => {
    const start = performance.now();
    await action();
    result[name] = Math.round(performance.now() - start);
  };
  await page.goto(base + "/admin/calendar");
  await page.locator(".studio-calendar-body").waitFor();
  const period = page.locator(".calendar-period");
  const previous = await period.innerText();
  const previousButton = page.locator(".calendar-nav-buttons button").nth(1);
  const nextButton = page.locator(".calendar-nav-buttons button").nth(2);
  await mark("calendarNextPeriod", async () => {
    await nextButton.click();
    await page.waitForFunction(
      (label) =>
        document.querySelector(".calendar-period")?.textContent.trim() !==
        label.trim(),
      previous,
    );
    await page.locator(".studio-calendar-body").waitFor();
  });
  await mark("calendarCachedPrevious", async () => {
    await previousButton.click();
    await page.waitForFunction(
      (label) =>
        document.querySelector(".calendar-period")?.textContent.trim() ===
        label.trim(),
      previous,
    );
    await page.locator(".studio-calendar-body").waitFor();
  });
  await mark("openCalendarDialog", async () => {
    await page.getByRole("button", { name: "Calendar settings" }).click();
    await page.getByRole("dialog").waitFor();
  });
  await mark("closeCalendarDialog", async () => {
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
  });
  await page.locator('nav a[href="/admin/customers"]').click();
  await page.getByPlaceholder("Search customers").waitFor();
  await page.locator("table tbody tr").first().waitFor();
  await mark("customerSearchFeedback", async () => {
    const input = page.getByPlaceholder("Search customers");
    await input.fill("Grace");
    assert.equal(await input.inputValue(), "Grace");
  });
  await mark("customerSearchResults", async () => {
    await page.waitForFunction(() => {
      const rows = [...document.querySelectorAll("table tbody tr")];
      return rows.length === 1 && rows[0].textContent.includes("Grace");
    });
  });
  await page.locator('nav a[href="/admin/bookings"]').click();
  await page.locator("table tbody tr").first().waitFor();
  await mark("bookingFilter", async () => {
    await page.getByRole("link", { name: "Upcoming", exact: true }).click();
    await page.waitForURL(
      (url) => url.searchParams.get("scope") === "upcoming",
    );
    await page.waitForFunction(() => {
      const rows = [...document.querySelectorAll("table tbody tr")];
      return (
        rows.length >= 1 &&
        rows.every((row) => row.textContent.includes("Confirmed"))
      );
    });
  });
  await mark("browserBack", async () => {
    await page.goBack();
    await page.waitForURL(base + "/admin/bookings");
    await page.locator("table tbody tr").first().waitFor();
  });
  await mark("browserForward", async () => {
    await page.goForward();
    await page.waitForURL(
      (url) => url.searchParams.get("scope") === "upcoming",
    );
    await page.locator("table tbody tr").first().waitFor();
  });
  return result;
}

async function measureRecords(page, request) {
  const headers = { Origin: base };
  const measurements = { legacy: [], scoped: [] };
  for (let i = 0; i < samples; i++) {
    const started = performance.now();
    const basis = await (await request.get(base + "/api/workspace")).json();
    basis.workspace.services.push({
      ...workspace.services[0],
      id: randomUUID(),
      name: "Legacy service " + i,
    });
    const response = await request.put(base + "/api/workspace", {
      headers,
      data: basis,
    });
    assert.equal(response.status(), 200);
    measurements.legacy.push({
      ms: Math.round(performance.now() - started),
      bytes: (await response.body()).byteLength,
    });
  }
  for (let i = 0; i < samples; i++) {
    const record = {
      ...workspace.services[0],
      id: randomUUID(),
      name: "Scoped service " + i,
    };
    const data = {
      kind: "services",
      record,
      previous: null,
      remove: false,
      requestId: randomUUID(),
    };
    const started = performance.now();
    const response = await request.put(
      base + "/api/admin/records/services/" + record.id,
      { headers, data },
    );
    assert.equal(response.status(), 200, await response.text());
    measurements.scoped.push({
      ms: Math.round(performance.now() - started),
      bytes: (await response.body()).byteLength,
      timing: response.headers()["server-timing"],
    });
    const replay = await request.put(
      base + "/api/admin/records/services/" + record.id,
      { headers, data },
    );
    assert.equal(replay.status(), 200);
    assert.deepEqual(await replay.json(), await response.json());
  }
  const concurrentRecord = {
    ...workspace.services[0],
    id: randomUUID(),
    name: "Concurrent service",
  };
  const concurrentInput = {
    kind: "services",
    record: concurrentRecord,
    previous: null,
    remove: false,
    requestId: randomUUID(),
  };
  const concurrentUrl =
    base + "/api/admin/records/services/" + concurrentRecord.id;
  const duplicates = await Promise.all([
    request.put(concurrentUrl, { headers, data: concurrentInput }),
    request.put(concurrentUrl, { headers, data: concurrentInput }),
  ]);
  assert.deepEqual(
    duplicates.map((response) => response.status()),
    [200, 200],
  );
  const previous = (await duplicates[0].json()).record;
  const edits = await Promise.all([
    request.put(concurrentUrl, {
      headers,
      data: {
        ...concurrentInput,
        requestId: randomUUID(),
        previous,
        record: { ...previous, name: "Concurrent edit A" },
      },
    }),
    request.put(concurrentUrl, {
      headers,
      data: {
        ...concurrentInput,
        requestId: randomUUID(),
        previous,
        record: { ...previous, name: "Concurrent edit B" },
      },
    }),
  ]);
  assert.deepEqual(
    edits.map((response) => response.status()).sort(),
    [200, 409],
  );
  const anonymous = await browser.newContext();
  assert.equal((await anonymous.request.get(concurrentUrl)).status(), 401);
  await anonymous.close();
  measurements.concurrentEditsAndDuplicateRequests = true;
  const timeoutInput = {
    ...concurrentInput,
    requestId: randomUUID(),
    record: { ...concurrentRecord, id: randomUUID(), name: "Timeout recovery" },
  };
  const timeoutUrl =
    base + "/api/admin/records/services/" + timeoutInput.record.id;
  await connection.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(724301)`;
    const response = await request.put(timeoutUrl, {
      headers,
      data: timeoutInput,
    });
    assert.equal(response.status(), 503, "Lock wait did not fail safely");
  });
  assert.equal(
    (await request.put(timeoutUrl, { headers, data: timeoutInput })).status(),
    200,
  );
  measurements.databaseTimeoutRecovery = true;

  const workspaceRequests = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/api/workspace")
      workspaceRequests.push(r.url());
  });
  await page.goto(base + "/admin/services");
  await page.getByRole("link", { name: "Add service", exact: true }).click();
  await page
    .getByLabel("Service name", { exact: true })
    .fill("Background test service");
  let completed = false;
  await page.route("**/api/admin/records/services/*", async (route) => {
    if (route.request().method() !== "PUT") return route.continue();
    await delay(1800);
    await route.continue();
  });
  page.on("response", (r) => {
    if (
      r.request().method() === "PUT" &&
      r.url().includes("/api/admin/records/services/")
    )
      completed = true;
  });
  const started = performance.now();
  await page.getByRole("button", { name: "Save service", exact: true }).click();
  await page
    .getByRole("link")
    .filter({ hasText: "Background test service" })
    .first()
    .waitFor();
  measurements.optimisticVisibleMs = Math.round(performance.now() - started);
  assert.equal(completed, false, "UI waited for the server");
  await page.screenshot({
    path: "test-results/service-pending.png",
    fullPage: true,
  });
  await page.getByText("Service saved", { exact: true }).last().waitFor();
  assert.equal(completed, true);
  assert.equal(
    workspaceRequests.length,
    0,
    "Service editor downloaded the entire workspace",
  );
  await page.unroute("**/api/admin/records/services/*");
  await page.getByRole("link", { name: "Add service", exact: true }).click();
  await page
    .getByLabel("Service name", { exact: true })
    .fill("Recoverable draft");
  await page.route("**/api/admin/records/services/*", (route) =>
    route.request().method() === "PUT"
      ? route.fulfill({
          status: 503,
          json: { error: "Database temporarily unavailable" },
        })
      : route.continue(),
  );
  await page.getByRole("button", { name: "Save service", exact: true }).click();
  await page.getByText(/Your draft is kept/).waitFor();
  await page.getByRole("link", { name: "Add service", exact: true }).click();
  assert.equal(
    await page.getByLabel("Service name", { exact: true }).inputValue(),
    "Recoverable draft",
  );
  await page.unroute("**/api/admin/records/services/*");
  await page
    .getByRole("link", { name: "Services", exact: true })
    .first()
    .click();
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === "PUT" &&
        response.url().includes("/api/admin/records/services/") &&
        response.status() === 200,
    ),
    page.getByRole("button", { name: "Retry", exact: true }).click(),
  ]);
  await page.getByText("Service saved", { exact: true }).last().waitFor();

  await page
    .getByRole("link", { name: "Customers", exact: true })
    .first()
    .click();
  await page.getByRole("link", { name: "Add customer", exact: true }).click();
  await page
    .getByLabel("Full name", { exact: true })
    .fill("Background customer");
  await page
    .getByLabel("Email", { exact: true })
    .fill("background@benchmark.invalid");
  await page.getByLabel("Phone", { exact: true }).fill("0412 777 832");
  await page
    .getByRole("button", { name: "Save customer", exact: true })
    .click();
  await page.getByText("Customer saved", { exact: true }).waitFor();
  await page
    .getByRole("link", { name: "Background customer", exact: false })
    .first()
    .click();
  assert.equal(
    await page.getByLabel("Full name", { exact: true }).inputValue(),
    "Background customer",
  );
  await page
    .getByRole("button", { name: "Remove customer", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Remove|Confirm/ })
    .click();
  await page.getByText("Customer removed", { exact: true }).waitFor();
  measurements.customerCreateAndDelete = true;
  measurements.failureRollbackAndRetry = true;
  measurements.serviceWorkspaceRequests = workspaceRequests.length;
  return measurements;
}

async function measureMutations(request) {
  const headers = { Origin: base };
  const day = addDays(dayOf(Date.now(), workspace.settings.timezone), 43);
  const service = workspace.services.find(({ id }) => id === "event");
  const data = {
    requestId: randomUUID(),
    day,
    start: instant(day, "10:00", workspace.settings.timezone),
    quantities: { event: 1 },
    location: "Salon",
    address: blankAddress,
    details: {
      name: "Benchmark customer",
      email: "customer@benchmark.invalid",
      phone: "0412 987 654",
    },
    eventType: "Special occasion",
    notes: "",
    requirements: "",
    photos: [],
    manual: false,
    policy: true,
  };
  const times = {};
  const timed = async (name, action, expected) => {
    const start = performance.now();
    const response = await action();
    const body = await response.json();
    times[name] = {
      ms: Math.round(performance.now() - start),
      status: response.status(),
    };
    assert.equal(
      response.status(),
      expected,
      typeof body.error === "string" ? body.error : name,
    );
    return body;
  };
  await timed(
    "submitEnquiry",
    () => request.post(base + "/api/enquiry", { headers, data }),
    201,
  );
  let basis = await (await request.get(base + "/api/workspace")).json();
  const save = async (name, change) => {
    change(basis.workspace);
    basis = await timed(
      name,
      () => request.put(base + "/api/workspace", { headers, data: basis }),
      200,
    );
  };
  const item = basis.workspace.enquiries.find(
    (row) => row.requestId === data.requestId,
  );
  await save("confirmEnquiry", (draft) => acceptEnquiry(draft, item));
  const record = {
    ...newAppointment(),
    day: addDays(day, 1),
    location: "Salon",
    customerId: workspace.customers[0].id,
    lines: [snapshot(service, 1)],
  };
  record.start = instant(record.day, "11:00", workspace.settings.timezone);
  await save("createBooking", (draft) => saveBooking(draft, record));
  const moved = {
    ...record,
    start: instant(record.day, "13:00", workspace.settings.timezone),
  };
  await save("rescheduleBooking", (draft) => saveBooking(draft, moved));
  return times;
}

try {
  await startDatabase();
  await prepareDatabase();
  app = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      String(port),
    ],
    {
      env: {
        ...process.env,
        BOOKING_MODE: "neon",
        DATABASE_URL: databaseUrl,
        APP_ORIGIN: base,
        BETTER_AUTH_SECRET: randomUUID() + randomUUID(),
        DATABASE_URL_UNPOOLED: "",
        RESEND_API_KEY: "",
        RESEND_WEBHOOK_SECRET: "",
        QSTASH_TOKEN: "",
        QSTASH_URL: "",
        UPSTASH_REDIS_REST_URL: "",
        UPSTASH_REDIS_REST_TOKEN: "",
        BLOB_READ_WRITE_TOKEN: "",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  for (const stream of [app.stdout, app.stderr])
    stream.on("data", (chunk) => {
      appOutput = (appOutput + chunk).slice(-4000);
    });
  for (
    let attempt = 0;
    attempt < 240 && !appOutput.includes("Ready in");
    attempt++
  ) {
    if (app.exitCode !== null) throw new Error(appOutput);
    await delay(250);
  }
  assert.ok(appOutput.includes("Ready in"), appOutput);
  browser = await chromium.launch();
  const { page, context, signInMs } = await connect();
  const mutationOnly = process.env.BRIDAL_BENCH_MUTATIONS_ONLY === "1";
  const result = {
    historical,
    samples,
    network,
    signInMs,
    ...(!mutationOnly &&
      process.env.BRIDAL_BENCH_AUTH_ONLY !== "1" &&
      process.env.BRIDAL_BENCH_RECORDS_ONLY !== "1" && {
        ...(await measureBrowser(page)),
        api: await measureApi(context.request),
        database: await measureDatabase(),
      }),
  };
  if (process.env.BRIDAL_BENCH_RECORDS_ONLY === "1") {
    result.records = await measureRecords(page, context.request);
  }
  if (process.env.BRIDAL_BENCH_AUTH_ONLY === "1") {
    result.authentication = [];
    const ui = await browser.newContext();
    const login = await ui.newPage();
    await login.goto(base + "/login");
    await login.getByLabel("Email address", { exact: true }).fill(email);
    await login.getByLabel("Password", { exact: true }).fill("wrong-password");
    await login.getByRole("button", { name: "Sign in", exact: true }).click();
    await login
      .getByRole("alert")
      .filter({ hasText: "Check your email" })
      .waitFor();
    await login.getByLabel("Password", { exact: true }).fill(password);
    await login.getByRole("button", { name: "Show password" }).click();
    assert.equal(
      await login.locator('[name="password"]').getAttribute("type"),
      "text",
    );
    await login.getByRole("button", { name: "Hide password" }).click();
    for (const width of [390, 768, 1440]) {
      await login.setViewportSize({ width, height: 900 });
      assert.ok(
        await login.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await login.screenshot({
        path: `test-results/auth-${width}.png`,
        fullPage: true,
      });
    }
    let submissions = 0;
    await login.route("**/api/auth/sign-in", async (route) => {
      submissions++;
      await delay(300);
      await route.continue();
    });
    const uiStart = performance.now();
    await login.getByRole("button", { name: "Sign in", exact: true }).click();
    await login
      .getByRole("button", { name: "Signing in...", exact: true })
      .waitFor();
    assert.ok(
      await login
        .getByRole("button", { name: "Signing in...", exact: true })
        .isDisabled(),
    );
    await login.waitForURL(base + "/admin");
    assert.equal(submissions, 1);
    result.signInTransitionMs = Math.round(performance.now() - uiStart);
    await login.getByRole("button", { name: "Account menu" }).last().click();
    await login.route("**/api/auth/sign-out", (route) =>
      route.fulfill({ status: 503, json: { error: "Temporary failure" } }),
    );
    await login
      .getByRole("menuitem", { name: "Sign out", exact: true })
      .click();
    await login
      .getByText("Could not sign out. Please try again.", { exact: true })
      .waitFor();
    assert.ok(login.url().endsWith("/admin"));
    await login.unroute("**/api/auth/sign-out");
    await login
      .getByRole("menuitem", { name: "Sign out", exact: true })
      .click();
    await login.waitForURL(base + "/login");
    await login.goto(base + "/admin");
    await login.waitForURL(base + "/login");
    await login.goBack();
    assert.ok(!login.url().includes("/admin"));
    await ui.close();

    for (let i = 0; i < samples; i++) {
      const session = i === 0 ? { context, signInMs } : await connect();
      const started = performance.now();
      const response = await session.context.request.post(
        base + "/api/auth/sign-out",
        { headers: { Origin: base, Accept: "application/json" } },
      );
      assert.equal(response.status(), 200);
      result.authentication.push({
        signInMs: session.signInMs,
        signOutMs: Math.round(performance.now() - started),
      });
      const protectedResponse = await session.context.request.get(
        base + "/api/admin/schedule/dashboard",
      );
      assert.equal(protectedResponse.status(), 401);
      await session.context.close();
    }
  }
  if (process.env.BRIDAL_BENCH_ASSERT === "1") {
    for (const [name, data] of Object.entries(result.navigation))
      assert.equal(data.workspace, 0, name + " fetched the entire workspace");
    assert.equal(result.api.calendar.status, 200);
    assert.equal(result.api.dashboard.status, 200);
    const signedOut = await browser.newContext();
    try {
      for (const endpoint of [
        "dashboard",
        "calendar?month=2026-12",
        "counts?from=2026-12-01&to=2026-12-07",
      ])
        assert.equal(
          (
            await signedOut.request.get(
              base + "/api/admin/schedule/" + endpoint,
            )
          ).status(),
          401,
        );
    } finally {
      await signedOut.close();
    }
  }
  if (mutationOnly || process.env.BRIDAL_BENCH_EXTENDED === "1") {
    if (!mutationOnly) result.interactions = await measureInteractions(page);
    try {
      result.mutations = await measureMutations(context.request);
    } catch (error) {
      result.mutationError = error.message;
      result.fixtureErrors = (await readFile(pgLog, "utf8"))
        .split(/\r?\n/)
        .filter((line) => line.includes("ERROR:"))
        .slice(-8);
      process.exitCode = 1;
    }
  }
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(appOutput);
  throw error;
} finally {
  await browser?.close();
  if (app && app.exitCode === null) {
    const exited = new Promise((resolve) => app.once("exit", resolve));
    app.kill();
    await exited;
  }
  await connection?.end();
  if (pgStarted)
    execFileSync(
      pgCommand("pg_ctl"),
      ["-D", pgData, "-m", "fast", "-w", "stop"],
      { stdio: "pipe", windowsHide: true },
    );
  if (
    path.dirname(fixture) === tmpdir() &&
    path.basename(fixture).startsWith("bridal-benchmark-db-")
  )
    await rm(fixture, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 100,
    });
}
