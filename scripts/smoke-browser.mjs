import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const baseUrl = process.env.SMOKE_BASE_URL ?? "http://127.0.0.1:4057";
const base = new URL(baseUrl);
assert(
  ["127.0.0.1", "localhost", "::1"].includes(base.hostname),
  "Browser smoke checks are restricted to a loopback server.",
);
const healthy = await fetch(base);
assert.equal(healthy.status, 200, "The local app should respond before browser checks.");

const profile = await mkdtemp(join(tmpdir(), "gong-reference-chrome-"));
const chrome = spawn(
  process.env.CHROME_BIN ?? "google-chrome",
  [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--disable-dev-shm-usage",
    "--no-first-run",
    "--remote-allow-origins=*",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "about:blank",
  ],
  { stdio: "ignore" },
);

let socket;
try {
  const activePortPath = join(profile, "DevToolsActivePort");
  let activePort = "";
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      activePort = (await readFile(activePortPath, "utf8")).split("\n")[0].trim();
      if (activePort) break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  assert(activePort, "Chrome DevTools did not start.");

  const pageResponse = await fetch(`http://127.0.0.1:${activePort}/json/new?${encodeURIComponent(baseUrl)}`, {
    method: "PUT",
  });
  assert.equal(pageResponse.status, 200);
  const page = await pageResponse.json();
  socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });

  let commandId = 0;
  const pending = new Map();
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (!message.id) return;
    const handlers = pending.get(message.id);
    if (!handlers) return;
    pending.delete(message.id);
    if (message.error) handlers.reject(new Error(message.error.message));
    else handlers.resolve(message.result);
  });
  function command(method, params = {}) {
    const id = ++commandId;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression) {
    const result = await command("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.text ?? "Browser evaluation failed");
    }
    return result.result.value;
  }
  async function waitFor(expression, label, timeout = 12_000) {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      if (await evaluate(expression)) return;
      await new Promise((resolve) => setTimeout(resolve, 120));
    }
    throw new Error(`Timed out waiting for ${label}`);
  }
  async function click(expression, label) {
    const clicked = await evaluate(expression);
    assert(clicked, `Could not click ${label}`);
  }
  async function fill(selector, value) {
    const result = await evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      if (!element) return false;
      const descriptor = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value");
      descriptor.set.call(element, ${JSON.stringify(value)});
      element.dispatchEvent(new Event("input", { bubbles: true }));
      element.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    })()`);
    assert(result, `Could not fill ${selector}`);
  }
  async function api(path) {
    return evaluate(`fetch(${JSON.stringify(path)}).then(response => response.json())`);
  }

  await command("Page.enable");
  await command("Runtime.enable");
  await command("Page.navigate", { url: baseUrl });
  await waitFor(`document.querySelector(".call-row") !== null`, "call library to render");

  const search = 'input[aria-label="Search calls, accounts, topics, and transcript"]';
  await fill(search, "Northstar Labs");
  await waitFor(`document.querySelectorAll(".call-row").length === 1`, "call search results");
  await click(`(() => { const row = document.querySelector(".call-row"); row?.click(); return Boolean(row); })()`, "searched call");
  await waitFor(`document.querySelector(".transcript-line") !== null`, "call transcript detail");
  assert((await evaluate("document.body.innerText")).includes("Transcript timeline"));

  await click(`(() => { const button = document.querySelector(".transcript-line button[aria-label^='Save transcript line']"); button?.click(); return Boolean(button); })()`, "snippet action");
  await waitFor(`document.querySelector("#snippet-title") !== null`, "snippet editor");
  await fill("#snippet-title", "Browser smoke highlight");
  await click(`(() => { const button = [...document.querySelectorAll("button")].find(item => item.innerText.includes("Save snippet")); button?.click(); return Boolean(button); })()`, "save snippet");
  await waitFor(`document.querySelector(".modal") === null`, "snippet save");
  const snippetsAfterSave = await api("/api/snippets");
  assert(snippetsAfterSave.snippets.some((snippet) => snippet.title === "Browser smoke highlight"));

  await fill(search, "Orbit Freight");
  await waitFor(`document.querySelector(".call-row")?.innerText.includes("Orbit Freight")`, "second call search");
  await click(`(() => { const row = document.querySelector(".call-row"); row?.click(); return Boolean(row); })()`, "Orbit Freight call");
  await waitFor(`document.querySelector("#linked-deal") !== null`, "deal link control");
  await evaluate(`(() => {
    const select = document.querySelector("#linked-deal");
    const descriptor = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
    descriptor.set.call(select, "deal-northstar");
    select.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  })()`);
  await waitFor(
    `fetch("/api/calls/call-orbit-discovery").then(response => response.json()).then(data => data.call?.dealId === "deal-northstar")`,
    "call-to-deal link to persist",
  );
  const linkedDeal = await api("/api/deals");
  assert(linkedDeal.deals.find((deal) => deal.dealId === "deal-northstar").callIds.includes("call-orbit-discovery"));

  await click(`(() => { const button = [...document.querySelectorAll(".nav-item")].find(item => item.textContent.includes("Deals")); button?.click(); return Boolean(button); })()`, "Deals navigation");
  await waitFor(`document.querySelector(".deal-card") !== null`, "deal board");
  await click(`(() => { const card = [...document.querySelectorAll(".deal-card")].find(item => item.innerText.includes("Launch operations workspace")); card?.click(); return Boolean(card); })()`, "Northstar deal editor");
  await waitFor(`document.querySelector("#deal-stage") !== null`, "deal editor");
  await fill("#deal-stage", "Negotiation");
  await fill("#deal-health", "At risk");
  await fill("#deal-risks", "Browser smoke risk");
  await fill("#deal-next-step", "Confirm the smoke-test follow-up");
  await click(`(() => { const button = [...document.querySelectorAll(".modal button")].find(item => item.innerText.includes("Save deal")); button?.click(); return Boolean(button); })()`, "save deal changes");
  await waitFor(`document.querySelector(".modal") === null`, "deal update");
  const persistedDeals = await api("/api/deals");
  const northstar = persistedDeals.deals.find((deal) => deal.dealId === "deal-northstar");
  assert.equal(northstar.stage, "Negotiation");
  assert(northstar.risks.includes("Browser smoke risk"));

  await click(`(() => { const button = [...document.querySelectorAll(".nav-item")].find(item => item.textContent.includes("Coaching")); button?.click(); return Boolean(button); })()`, "Coaching navigation");
  await waitFor(`document.querySelector("#coach-call") !== null`, "coaching form");
  await fill("#coach-call", "call-orbit-discovery");
  await fill("#coach-summary", "Browser smoke coaching note");
  await click(`(() => { const button = [...document.querySelectorAll("button")].find(item => item.innerText.includes("Save scorecard")); button?.click(); return Boolean(button); })()`, "save coaching scorecard");
  await waitFor(`fetch("/api/coaching?callId=call-orbit-discovery").then(response => response.json()).then(data => data.coaching.some(item => item.note === "Browser smoke coaching note"))`, "coaching persistence");

  await click(`(() => { const button = [...document.querySelectorAll(".nav-item")].find(item => item.textContent.includes("Forecast")); button?.click(); return Boolean(button); })()`, "Forecast navigation");
  await waitFor(`document.querySelector('input[aria-label="Proposal illustrative weight"]') !== null`, "forecast configuration");
  await fill('input[aria-label="Proposal illustrative weight"]', "0.75");
  await waitFor(`document.querySelector('label[for="weight-Proposal"]')?.innerText.includes("75%")`, "stage-weight editor update");
  await click(`(() => { const button = [...document.querySelectorAll("button")].find(item => item.innerText.includes("Save weights")); button?.click(); return Boolean(button); })()`, "save forecast weights");
  await waitFor(`fetch("/api/analytics").then(response => response.json()).then(data => data.stageWeights.Proposal === 0.75)`, "forecast setting persistence");

  await command("Page.navigate", { url: baseUrl });
  await waitFor(`document.querySelector(".call-row") !== null`, "workspace reload");
  const afterReload = await api("/api/calls/call-orbit-discovery");
  assert.equal(afterReload.call.dealId, "deal-northstar");
  assert(afterReload.deal.timeline.some((item) => item.label === "Call linked"));
  const coachingAfterReload = await api("/api/coaching?callId=call-orbit-discovery");
  assert(coachingAfterReload.coaching.some((item) => item.note === "Browser smoke coaching note"));
  const analyticsAfterReload = await api("/api/analytics");
  assert.equal(analyticsAfterReload.stageWeights.Proposal, 0.75);

  console.log("Browser smoke passed: search, transcript detail, snippet save, deal link/edit, coaching, forecast config, and reload persistence.");
} finally {
  socket?.close();
  if (chrome.exitCode === null) {
    chrome.kill("SIGTERM");
    await Promise.race([
      once(chrome, "exit"),
      new Promise((resolve) => setTimeout(resolve, 2_000)),
    ]);
  }
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      await rm(profile, { recursive: true, force: true });
      break;
    } catch (error) {
      if (attempt === 3 || error?.code !== "ENOTEMPTY") throw error;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
}
