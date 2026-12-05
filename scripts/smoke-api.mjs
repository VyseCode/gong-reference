import assert from "node:assert/strict";

const baseUrl = new URL(process.env.SMOKE_BASE_URL ?? "http://127.0.0.1:4057");
assert(
  ["127.0.0.1", "localhost", "::1"].includes(baseUrl.hostname),
  "Smoke checks are restricted to a loopback server.",
);

async function request(path, init) {
  const response = await fetch(new URL(path, baseUrl), {
    ...init,
    headers: { "content-type": "application/json", ...init?.headers },
  });
  const data = await response.json();
  return { response, data };
}

const calls = await request("/api/calls");
assert.equal(calls.response.status, 200);
assert(calls.data.total >= 6, "Expected six seeded synthetic calls.");

const search = await request("/api/calls?q=handoff");
assert.equal(search.response.status, 200);
assert(search.data.calls.length > 0, "Transcript-aware search should find handoff.");

const detail = await request("/api/calls/call-northstar-discovery");
assert.equal(detail.response.status, 200);
assert(detail.data.call.transcript.length >= 5);
assert(detail.data.deal, "Seed call should resolve its related fictional deal.");

const deals = await request("/api/deals");
assert.equal(deals.response.status, 200);
assert(deals.data.deals.length >= 4);

const snippets = await request("/api/snippets");
assert.equal(snippets.response.status, 200);
assert(snippets.data.snippets.length >= 2);

const coaching = await request("/api/coaching");
assert.equal(coaching.response.status, 200);
assert(coaching.data.coaching.length >= 3);

const analytics = await request("/api/analytics");
assert.equal(analytics.response.status, 200);
assert.equal(typeof analytics.data.illustrativePipeline, "number");
assert(analytics.data.stageWeights.Proposal >= 0 && analytics.data.stageWeights.Proposal <= 1);

const invalidSnippet = await request("/api/snippets", {
  method: "POST",
  body: JSON.stringify({ callId: "unknown" }),
});
assert.equal(invalidSnippet.response.status, 400);

const invalidWindow = await request("/api/analytics", {
  method: "PATCH",
  body: JSON.stringify({ windowDays: 500 }),
});
assert.equal(invalidWindow.response.status, 400);

console.log("API smoke passed: library search, call detail, deal/snippet/coaching reads, analytics, validation.");
