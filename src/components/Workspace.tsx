"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

type View = "calls" | "deals" | "coaching" | "forecast" | "topics";
type TranscriptLine = {
  speaker: string;
  role: "Rep" | "Prospect";
  time: string;
  text: string;
  highlight?: string;
};
type CallRecord = {
  callId: string;
  title: string;
  account: string;
  participants: string[];
  owner: string;
  happenedAt: string;
  durationMinutes: number;
  outcome: string;
  summary: string;
  dealId: string;
  tags: string[];
  transcript: TranscriptLine[];
  metrics: {
    repTalk: number;
    prospectTalk: number;
    questions: number;
    longestMonologue: number;
    topics: string[];
  };
};
type DealRecord = {
  dealId: string;
  name: string;
  account: string;
  owner: string;
  amount: number;
  stage: string;
  closeDate: string;
  health: string;
  risks: string[];
  nextStep: string;
  callIds: string[];
  timeline: { date: string; label: string; detail: string }[];
};
type SnippetRecord = {
  snippetId: string;
  callId: string;
  title: string;
  text: string;
  tags: string[];
  createdBy: string;
  createdAt: string;
};
type CoachingRecord = {
  coachingId: string;
  callId: string;
  rep: string;
  overallScore: number;
  dimensions: { name: string; score: number; note: string }[];
  note: string;
  createdAt: string;
};
type Analytics = {
  windowDays: number;
  callCount: number;
  dealCount: number;
  totalPipeline: number;
  illustrativePipeline: number;
  averageRepTalk: number;
  averageQuestions: number;
  stageWeights: Record<string, number>;
  topics: { topic: string; count: number }[];
  stages: { stage: string; count: number }[];
};
type CallDetail = {
  call: CallRecord;
  snippets: SnippetRecord[];
  coaching: CoachingRecord[];
  deal: DealRecord | null;
};
type ApiEnvelope<T> = T & { error?: string };

const stages = ["Discovery", "Evaluation", "Proposal", "Negotiation", "Closed won"];
const healthOptions = ["On track", "At risk", "Needs attention"];
const defaultDimensions = ["Discovery depth", "Listening", "Clear next step"];

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const result = (await response.json().catch(() => ({}))) as ApiEnvelope<T>;
  if (!response.ok) throw new Error(result.error ?? `Request failed (${response.status})`);
  return result;
}

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function money(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

function dateLabel(value: string) {
  return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function healthClass(health: string) {
  return `health-badge health-${health.toLowerCase().replaceAll(" ", "-")}`;
}

export default function Workspace() {
  const [view, setView] = useState<View>("calls");
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [deals, setDeals] = useState<DealRecord[]>([]);
  const [snippets, setSnippets] = useState<SnippetRecord[]>([]);
  const [coaching, setCoaching] = useState<CoachingRecord[]>([]);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [stageWeightDraft, setStageWeightDraft] = useState<Record<string, number>>({});
  const [detail, setDetail] = useState<CallDetail | null>(null);
  const [selectedCallId, setSelectedCallId] = useState("");
  const [query, setQuery] = useState("");
  const [accountFilter, setAccountFilter] = useState("");
  const [ownerFilter, setOwnerFilter] = useState("");
  const [callsLoading, setCallsLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [bootLoading, setBootLoading] = useState(true);
  const [error, setError] = useState("");
  const [detailError, setDetailError] = useState("");
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [snippetTarget, setSnippetTarget] = useState<TranscriptLine | null>(null);
  const [snippetTitle, setSnippetTitle] = useState("");
  const [snippetTags, setSnippetTags] = useState("discovery");
  const [coachCallId, setCoachCallId] = useState("");
  const [coachScores, setCoachScores] = useState<number[]>([4, 4, 4]);
  const [coachNotes, setCoachNotes] = useState(["", "", ""]);
  const [coachSummary, setCoachSummary] = useState("");
  const [dealDraft, setDealDraft] = useState<DealRecord | null>(null);
  const [dealRiskText, setDealRiskText] = useState("");

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (accountFilter) params.set("account", accountFilter);
    if (ownerFilter) params.set("owner", ownerFilter);
    api<{ calls: CallRecord[] }>(`/api/calls?${params.toString()}`)
      .then(({ calls: results }) => {
        if (!active) return;
        setCalls(results);
        setCoachCallId((current) => current || results[0]?.callId || "");
        setSelectedCallId((current) =>
          current && results.some((call) => call.callId === current)
            ? current
            : results[0]?.callId ?? "",
        );
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load calls");
      })
      .finally(() => {
        if (active) setCallsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, accountFilter, ownerFilter]);

  useEffect(() => {
    let active = true;
    Promise.all([
      api<{ deals: DealRecord[] }>("/api/deals"),
      api<{ snippets: SnippetRecord[] }>("/api/snippets"),
      api<{ coaching: CoachingRecord[] }>("/api/coaching"),
      api<Analytics>("/api/analytics"),
    ])
      .then(([dealResult, snippetResult, coachingResult, analyticsResult]) => {
        if (!active) return;
        setDeals(dealResult.deals);
        setSnippets(snippetResult.snippets);
        setCoaching(coachingResult.coaching);
        setAnalytics(analyticsResult);
        setStageWeightDraft(analyticsResult.stageWeights);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Workspace data unavailable");
      })
      .finally(() => {
        if (active) setBootLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedCallId) return;
    let active = true;
    api<CallDetail>(`/api/calls/${encodeURIComponent(selectedCallId)}`)
      .then((result) => {
        if (active) setDetail(result);
      })
      .catch((cause: unknown) => {
        if (active) setDetailError(cause instanceof Error ? cause.message : "Call details unavailable");
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedCallId, revision]);

  const owners = useMemo(() => [...new Set(calls.map((call) => call.owner))], [calls]);
  const accounts = useMemo(
    () => [...new Set(calls.map((call) => call.account))].sort(),
    [calls],
  );
  const activeDetail = detail?.call.callId === selectedCallId ? detail : null;
  const currentCall = activeDetail?.call;
  const titleByView: Record<View, string> = {
    calls: "Call library",
    deals: "Deal board",
    coaching: "Coaching",
    forecast: "Forecast & engagement",
    topics: "Topics & snippets",
  };

  async function saveSnippet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!snippetTarget || !currentCall) return;
    setSaving(true);
    setError("");
    try {
      const { snippet } = await api<{ snippet: SnippetRecord }>("/api/snippets", {
        method: "POST",
        body: JSON.stringify({
          callId: currentCall.callId,
          title: snippetTitle || "Call highlight",
          text: snippetTarget.text,
          tags: snippetTags.split(",").map((tag) => tag.trim()).filter(Boolean),
        }),
      });
      setSnippets((items) => [snippet, ...items]);
      setSnippetTarget(null);
      setSnippetTitle("");
      setDetailLoading(true);
      setRevision((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save snippet");
    } finally {
      setSaving(false);
    }
  }

  async function linkCall(dealId: string) {
    if (!currentCall) return;
    setSaving(true);
    try {
      await api(`/api/calls/${encodeURIComponent(currentCall.callId)}`, {
        method: "PATCH",
        body: JSON.stringify({ dealId }),
      });
      setDetailLoading(true);
      setRevision((value) => value + 1);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not link call");
    } finally {
      setSaving(false);
    }
  }

  async function saveDeal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dealDraft) return;
    setSaving(true);
    try {
      const { deal } = await api<{ deal: DealRecord }>(
        `/api/deals/${encodeURIComponent(dealDraft.dealId)}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            stage: dealDraft.stage,
            health: dealDraft.health,
            risks: dealRiskText.split("\n").map((risk) => risk.trim()).filter(Boolean),
            nextStep: dealDraft.nextStep,
          }),
        },
      );
      setDeals((items) => items.map((item) => (item.dealId === deal.dealId ? deal : item)));
      setDealDraft(null);
      setDetailLoading(true);
      setRevision((value) => value + 1);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update deal");
    } finally {
      setSaving(false);
    }
  }

  async function saveCoaching(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!coachCallId) return;
    setSaving(true);
    try {
      const dimensions = defaultDimensions.map((name, index) => ({
        name,
        score: coachScores[index] ?? 4,
        note: coachNotes[index] ?? "",
      }));
      const { coaching: saved } = await api<{ coaching: CoachingRecord }>("/api/coaching", {
        method: "POST",
        body: JSON.stringify({ callId: coachCallId, dimensions, note: coachSummary }),
      });
      setCoaching((items) => [saved, ...items]);
      setCoachSummary("");
      setCoachNotes(["", "", ""]);
      if (coachCallId === selectedCallId) {
        setDetailLoading(true);
        setRevision((value) => value + 1);
      }
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save scorecard");
    } finally {
      setSaving(false);
    }
  }

  async function saveWindow(windowDays: number) {
    setSaving(true);
    try {
      await api("/api/analytics", {
        method: "PATCH",
        body: JSON.stringify({ windowDays }),
      });
      const updated = await api<Analytics>("/api/analytics");
      setAnalytics(updated);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save analytics window");
    } finally {
      setSaving(false);
    }
  }

  async function saveStageWeights() {
    if (!analytics) return;
    setSaving(true);
    try {
      await api("/api/analytics", {
        method: "PATCH",
        body: JSON.stringify({ stageWeights: stageWeightDraft }),
      });
      const updated = await api<Analytics>("/api/analytics");
      setAnalytics(updated);
      setStageWeightDraft(updated.stageWeights);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save stage weights");
    } finally {
      setSaving(false);
    }
  }

  function editDeal(deal: DealRecord) {
    setDealDraft({ ...deal, risks: [...deal.risks] });
    setDealRiskText(deal.risks.join("\n"));
  }

  function renderCalls() {
    return (
      <>
        <div className="toolbar">
          <label className="search-box">
            <span aria-hidden="true">⌕</span>
            <input
              aria-label="Search calls, accounts, topics, and transcript"
              onChange={(event) => {
                setCallsLoading(true);
                setError("");
                setDetailError("");
                setQuery(event.target.value);
              }}
              placeholder="Search calls, accounts, topics, transcript..."
              value={query}
            />
          </label>
          <label className="filter-wrap">
            <select
              aria-label="Filter by account"
              className="filter-select"
              onChange={(event) => {
                setCallsLoading(true);
                setError("");
                setDetailError("");
                setAccountFilter(event.target.value);
              }}
              value={accountFilter}
            >
              <option value="">All accounts</option>
              {accounts.map((account) => <option key={account}>{account}</option>)}
            </select>
          </label>
          <label className="filter-wrap">
            <select
              aria-label="Filter by rep"
              className="filter-select"
              onChange={(event) => {
                setCallsLoading(true);
                setError("");
                setDetailError("");
                setOwnerFilter(event.target.value);
              }}
              value={ownerFilter}
            >
              <option value="">All reps</option>
              {owners.map((owner) => <option key={owner}>{owner}</option>)}
            </select>
          </label>
          <span className="toolbar-count">{callsLoading ? "Loading…" : `${calls.length} calls`}</span>
        </div>
        {error && <div className="error-banner" role="alert">{error}</div>}
        <div className="call-workspace">
          <section aria-label="Call records" className="panel list-panel">
            <div className="panel-heading">
              <span className="panel-title">Recent calls</span>
              <span className="panel-caption">{callsLoading ? "…" : `${calls.length} records`}</span>
            </div>
            {callsLoading ? (
              <div className="loading-state">Loading synthetic calls…</div>
            ) : calls.length === 0 ? (
              <div className="empty-state">No calls match these filters.<br />Try another search or account.</div>
            ) : (
              <div className="call-list">
                {calls.map((call) => (
                  <button
                    aria-current={selectedCallId === call.callId ? "true" : undefined}
                    className={`call-row ${selectedCallId === call.callId ? "selected" : ""}`}
                    key={call.callId}
                    onClick={() => {
                      if (call.callId === selectedCallId) return;
                      setDetail(null);
                      setDetailLoading(true);
                      setDetailError("");
                      setSelectedCallId(call.callId);
                    }}
                    type="button"
                  >
                    <span className="call-row-top">
                      <span>◷</span><span>{call.outcome}</span>
                      <span className="row-date">{dateLabel(call.happenedAt)}</span>
                    </span>
                    <span className="call-row-title">{call.title.replace(/^[^·]+·\s*/, "")}</span>
                    <span className="call-row-account">{call.account}</span>
                    <span className="call-row-bottom">
                      <span className="rep-pill"><span className="rep-mini">{initials(call.owner)}</span>{call.owner}</span>
                      <span className="duration">{call.durationMinutes} min</span>
                    </span>
                    <span className="tag-list">
                      {call.tags.slice(0, 2).map((tag) => <span className="tag" key={tag}>{tag}</span>)}
                      {call.dealId && <span className="tag pink">linked</span>}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section aria-label="Call transcript" className="panel transcript-panel">
            {detailLoading || (!activeDetail && Boolean(selectedCallId)) ? (
              <div className="page-loading">Opening the synthetic call…</div>
            ) : detailError ? (
              <div className="error-banner">{detailError}</div>
            ) : !currentCall ? (
              <div className="empty-state">Select a call to view its generated transcript and context.</div>
            ) : (
              <>
                <div className="call-detail-head">
                  <div className="detail-kicker">
                    <span>CALL REVIEW</span><span className="separator">·</span>
                    <span>{dateLabel(currentCall.happenedAt)}</span><span className="separator">·</span>
                    <span>{currentCall.durationMinutes} min</span>
                  </div>
                  <div className="detail-title-row">
                    <div>
                      <div className="detail-title">{currentCall.title}</div>
                      <div className="detail-account">{currentCall.participants.join(" · ")}</div>
                    </div>
                    <div className="detail-action-row">
                      <button className="text-button" onClick={() => setSnippetTarget(currentCall.transcript[0] ?? null)} type="button">＋ Snippet</button>
                    </div>
                  </div>
                </div>
                <div className="call-player">
                  <div className="player-top">
                    <span className="player-label"><span className="wave-icon">▥</span> Transcript timeline</span>
                    <span className="no-audio">Text-only sample · no recording</span>
                  </div>
                  <div aria-label="Illustrative transcript timeline, not audio" className="waveform" role="img">
                    {Array.from({ length: 60 }, (_, index) => (
                      <i key={index} style={{ height: `${5 + ((index * 17 + 13) % 20)}px` }} />
                    ))}
                  </div>
                  <div className="player-foot"><span>00:00</span><span>Generated transcript markers</span><span>{currentCall.durationMinutes}:00</span></div>
                </div>
                <div className="metrics-grid">
                  <div className="metric-card">
                    <div className="metric-top">Talk ratio · rep</div>
                    <div className="metric-value">{currentCall.metrics.repTalk}%</div>
                    <div className="ratio-bar"><span style={{ width: `${currentCall.metrics.repTalk}%` }} /><span style={{ width: `${currentCall.metrics.prospectTalk}%` }} /></div>
                    <div className="metric-sub">{currentCall.metrics.prospectTalk}% prospect</div>
                  </div>
                  <div className="metric-card">
                    <div className="metric-top">Questions asked</div>
                    <div className="metric-value">{currentCall.metrics.questions}</div>
                    <div className="metric-sub">Across this call</div>
                  </div>
                  <div className="metric-card">
                    <div className="metric-top">Longest monologue</div>
                    <div className="metric-value">{currentCall.metrics.longestMonologue}<small>m</small></div>
                    <div className="metric-sub">Illustrative signal</div>
                  </div>
                </div>
                <div className="section-heading">
                  <h3>Transcript</h3><span>{currentCall.transcript.length} speaker turns</span>
                </div>
                <div className="transcript-list">
                  {currentCall.transcript.map((line, index) => (
                    <div className={`transcript-line ${line.highlight ? "highlighted" : ""}`} key={`${line.time}-${index}`}>
                      <span className="line-time">{line.time}</span>
                      <div>
                        <div className={`speaker-name ${line.role === "Prospect" ? "prospect" : ""}`}>{line.speaker}<span className="panel-caption"> · {line.role}</span></div>
                        <p className="line-text">{line.text}</p>
                        {line.highlight && <span className="line-highlight">✦ {line.highlight}</span>}
                      </div>
                      <button
                        aria-label={`Save transcript line at ${line.time} as snippet`}
                        className="icon-button line-tools"
                        onClick={() => {
                          setSnippetTarget(line);
                          setSnippetTitle(line.highlight ? "Call highlight" : "Call snippet");
                        }}
                        title="Save as snippet"
                        type="button"
                      >⌑</button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>

          <aside aria-label="Account and coaching context" className="panel context-panel">
            <div className="context-section">
              <div className="context-head">
                <span className="context-title">Deal context</span>
                {activeDetail?.deal && <button className="context-link" onClick={() => editDeal(activeDetail.deal!)} type="button">Edit</button>}
              </div>
              <label className="context-label" htmlFor="linked-deal">Linked deal</label>
              <select
                className="filter-select"
                disabled={!currentCall || saving}
                id="linked-deal"
                onChange={(event) => void linkCall(event.target.value)}
                style={{ width: "100%" }}
                value={currentCall?.dealId ?? ""}
              >
                <option value="">No linked deal</option>
                {deals.map((deal) => <option key={deal.dealId} value={deal.dealId}>{deal.account} · {deal.stage}</option>)}
              </select>
              {activeDetail?.deal ? (
                <>
                  <div className="context-label">Opportunity</div>
                  <div className="deal-name">{activeDetail.deal.name}</div>
                  <div className="deal-amount">{money(activeDetail.deal.amount)}</div>
                  <span className={healthClass(activeDetail.deal.health)}>{activeDetail.deal.health}</span>
                  <div className="context-label">Next step</div>
                  <div className="context-value">{activeDetail.deal.nextStep}</div>
                  <div className="context-label">Risks</div>
                  {activeDetail.deal.risks.map((risk) => <div className="risk-item" key={risk}>{risk}</div>)}
                </>
              ) : (
                <p className="empty-context">Link this call to a fictional deal to keep its notes and next steps together.</p>
              )}
            </div>
            <div className="context-section">
              <div className="context-head"><span className="context-title">Account timeline</span></div>
              {activeDetail?.deal?.timeline.length ? (
                <div className="context-timeline">
                  {activeDetail.deal.timeline.slice(0, 3).map((item, index) => (
                    <div className="timeline-item" key={`${item.label}-${index}`}>
                      <div className="timeline-label">{item.label}</div>
                      <div className="timeline-detail">{item.detail}</div>
                    </div>
                  ))}
                </div>
              ) : <p className="empty-context">No linked deal timeline yet.</p>}
            </div>
            <div className="context-section">
              <div className="context-head">
                <span className="context-title">Coaching scorecard</span>
                <button className="context-link" onClick={() => setView("coaching")} type="button">Open</button>
              </div>
              {activeDetail?.coaching[0] ? (
                <>
                  <div className="coaching-mini">
                    <span className="score-number">{activeDetail.coaching[0].overallScore.toFixed(1)}<small>/5</small></span>
                    <span className="score-stars">★★★★★</span>
                  </div>
                  <div className="coaching-note">{activeDetail.coaching[0].note}</div>
                </>
              ) : <p className="empty-context">No scorecard yet. Add a coaching note from the Coaching view.</p>}
            </div>
          </aside>
        </div>
      </>
    );
  }

  function renderDeals() {
    return (
      <>
        {error && <div className="error-banner" role="alert">{error}</div>}
        <div className="stat-grid">
          <Stat label="Open opportunities" value={String(deals.length)} foot="Fictional deal records" />
          <Stat label="Total pipeline" value={money(deals.reduce((sum, deal) => sum + deal.amount, 0))} foot="Unweighted, illustrative" />
          <Stat label="At risk" value={String(deals.filter((deal) => deal.health !== "On track").length)} foot="Based on editable demo flags" />
          <Stat label="Linked calls" value={String(deals.reduce((sum, deal) => sum + deal.callIds.length, 0))} foot="From the synthetic call library" />
        </div>
        <div className="deal-board">
          {stages.map((stage) => {
            const stageDeals = deals.filter((deal) => deal.stage === stage);
            return (
              <section className="deal-column" key={stage}>
                <div className="column-head"><span>{stage}</span><span className="column-count">{stageDeals.length}</span></div>
                {stageDeals.map((deal) => (
                  <button className="deal-card" key={deal.dealId} onClick={() => editDeal(deal)} type="button">
                    <div className="deal-card-name">{deal.name}</div>
                    <div className="deal-card-account">{deal.account}</div>
                    <div className="deal-card-amount">{money(deal.amount)}</div>
                    <div className="deal-card-bottom">
                      <span className="deal-owner">{deal.owner}</span>
                      <span className={healthClass(deal.health)}>{deal.health}</span>
                    </div>
                  </button>
                ))}
                {stageDeals.length === 0 && <div className="empty-state" style={{ fontSize: 9, padding: "20px 4px" }}>No deals here</div>}
              </section>
            );
          })}
        </div>
        <p className="panel-caption" style={{ marginTop: 12 }}>Select a card to update its stage, risks, health, and next step. All changes remain in the local MongoDB workspace.</p>
      </>
    );
  }

  function renderCoaching() {
    const byCall = new Map(calls.map((call) => [call.callId, call]));
    return (
      <>
        {error && <div className="error-banner" role="alert">{error}</div>}
        <div className="page-heading" style={{ marginTop: 19 }}>
          <div><div className="eyebrow">Manager workspace</div><h1>Coaching & scorecards</h1><p className="heading-sub">Practice notes against fictional calls. Scores are illustrative, not employee evaluations.</p></div>
          <span className="demo-pill">{coaching.length} scorecards</span>
        </div>
        <form className="form-card" onSubmit={(event) => void saveCoaching(event)}>
          <h3>New call review</h3>
          <div className="form-grid">
            <div className="form-field full">
              <label htmlFor="coach-call">Call to review</label>
              <select id="coach-call" onChange={(event) => setCoachCallId(event.target.value)} value={coachCallId}>
                {calls.map((call) => <option key={call.callId} value={call.callId}>{call.account} · {call.title}</option>)}
              </select>
            </div>
            {defaultDimensions.map((name, index) => (
              <div className="form-field" key={name}>
                <label htmlFor={`score-${index}`}>{name} (1–5)</label>
                <select
                  id={`score-${index}`}
                  onChange={(event) => setCoachScores((values) => values.map((value, scoreIndex) => scoreIndex === index ? Number(event.target.value) : value))}
                  value={coachScores[index]}
                >
                  {[1, 2, 3, 4, 5].map((score) => <option key={score} value={score}>{score} / 5</option>)}
                </select>
              </div>
            ))}
            <div className="form-field full">
              <label htmlFor="coach-summary">Coaching note</label>
              <textarea id="coach-summary" maxLength={500} onChange={(event) => setCoachSummary(event.target.value)} placeholder="Capture one concrete observation and a useful practice prompt…" value={coachSummary} />
            </div>
          </div>
          <div className="form-actions"><button className="primary-button" disabled={saving || !coachCallId} type="submit">{saving ? "Saving…" : "Save scorecard"}</button></div>
        </form>
        <div className="scorecard-list">
          {coaching.length === 0 ? <div className="empty-panel">No coaching notes yet. Add a scorecard above.</div> : coaching.map((item) => {
            const call = byCall.get(item.callId);
            return (
              <article className="scorecard" key={item.coachingId}>
                <div className="scorecard-head">
                  <div>
                    <div className="scorecard-title">{call?.account ?? "Synthetic account"} · {item.rep}</div>
                    <div className="scorecard-sub">{call?.title ?? "Call review"} · {item.createdAt ? dateLabel(item.createdAt) : "Seeded review"}</div>
                  </div>
                  <span className="score-number">{item.overallScore.toFixed(1)}<small>/5</small></span>
                </div>
                {item.dimensions.map((dimension) => (
                  <div className="dimension-row" key={dimension.name}>
                    <span className="dimension-name">{dimension.name}</span>
                    <span aria-label={`${dimension.score} out of 5`} className="dimension-score">{"★".repeat(dimension.score)}{"☆".repeat(5 - dimension.score)}</span>
                    <span className="dimension-note">{dimension.note}</span>
                  </div>
                ))}
                <div className="scorecard-note">{item.note}</div>
              </article>
            );
          })}
        </div>
      </>
    );
  }

  function renderForecast() {
    if (!analytics) return <div className="empty-panel">{bootLoading ? "Loading engagement analytics…" : "Analytics are not available."}</div>;
    const maxStage = Math.max(1, ...analytics.stages.map((item) => item.count));
    const maxTopic = Math.max(1, ...analytics.topics.map((item) => item.count));
    return (
      <>
        {error && <div className="error-banner" role="alert">{error}</div>}
        <div className="page-heading" style={{ marginTop: 19 }}>
          <div><div className="eyebrow">Deterministic rollup</div><h1>Forecast & engagement</h1><p className="heading-sub">Fixed stage weights and synthetic activity signals — not a sales prediction.</p></div>
          <label className="filter-wrap">
            <select aria-label="Analytics time window" className="filter-select" disabled={saving} onChange={(event) => void saveWindow(Number(event.target.value))} value={analytics.windowDays}>
              {[7, 30, 60, 90, 180].map((days) => <option key={days} value={days}>Last {days} days</option>)}
            </select>
          </label>
        </div>
        <div className="stat-grid">
          <Stat label="Illustrative weighted pipeline" value={money(analytics.illustrativePipeline)} foot="Fixed stage weighting · scenario only" />
          <Stat label="Unweighted pipeline" value={money(analytics.totalPipeline)} foot="Sum of fictional deal amounts" />
          <Stat label="Calls in window" value={String(analytics.callCount)} foot={`${analytics.windowDays}-day activity window`} />
          <Stat label="Average rep talk ratio" value={`${analytics.averageRepTalk}%`} foot={`${analytics.averageQuestions} questions per call · average`} />
        </div>
        <section className="large-card">
          <div className="context-head"><h2>Illustrative stage weights</h2><button className="primary-button" disabled={saving} onClick={() => void saveStageWeights()} type="button">{saving ? "Saving…" : "Save weights"}</button></div>
          <p className="card-sub">Adjust the deterministic scenario assumptions used in the weighted pipeline rollup. These are not outcome predictions.</p>
          <div className="topic-grid">
            {stages.map((stage) => (
              <div className="form-field" key={stage}>
                <label htmlFor={`weight-${stage}`}>{stage} · {Math.round((stageWeightDraft[stage] ?? 0) * 100)}%</label>
                <input
                  aria-label={`${stage} illustrative weight`}
                  id={`weight-${stage}`}
                  max="1"
                  min="0"
                  onChange={(event) => setStageWeightDraft((current) => ({ ...current, [stage]: Number(event.target.value) }))}
                  step="0.05"
                  type="range"
                  value={stageWeightDraft[stage] ?? 0}
                />
              </div>
            ))}
          </div>
        </section>
        <div className="topic-grid">
          <section className="large-card">
            <h2>Pipeline by stage</h2><p className="card-sub">Opportunity count · illustrative snapshot</p>
            <div className="bars-list">
              {stages.map((stage) => {
                const count = analytics.stages.find((item) => item.stage === stage)?.count ?? 0;
                return <div className="bar-row" key={stage}><span className="bar-name">{stage}</span><div className="bar-track"><div className="bar-fill" style={{ width: `${(count / maxStage) * 100}%` }} /></div><span className="bar-num">{count}</span></div>;
              })}
            </div>
          </section>
          <section className="large-card">
            <h2>Conversation topics</h2><p className="card-sub">Frequency in generated call records</p>
            <div className="bars-list">
              {analytics.topics.length ? analytics.topics.map((item) => <div className="bar-row" key={item.topic}><span className="bar-name">{item.topic}</span><div className="bar-track"><div className="bar-fill" style={{ width: `${(item.count / maxTopic) * 100}%` }} /></div><span className="bar-num">{item.count}</span></div>) : <div className="empty-state">No topics in this window.</div>}
            </div>
          </section>
        </div>
        <div className="forecast-note">Illustrative scenario math only: stage weights are editable local assumptions. This app does not estimate deal outcomes, recommend sales actions, or connect to a CRM.</div>
      </>
    );
  }

  function renderTopics() {
    const topicCounts = new Map<string, number>();
    for (const call of calls) for (const topic of call.metrics.topics) topicCounts.set(topic, (topicCounts.get(topic) ?? 0) + 1);
    return (
      <>
        {error && <div className="error-banner" role="alert">{error}</div>}
        <div className="page-heading" style={{ marginTop: 19 }}>
          <div><div className="eyebrow">Call library signals</div><h1>Topics & snippets</h1><p className="heading-sub">Curated moments saved from generated transcripts.</p></div>
          <span className="demo-pill">{snippets.length} saved snippets</span>
        </div>
        <div className="large-card">
          <h2>Frequent topics</h2><p className="card-sub">Tags attached to fictional calls · no external content</p>
          <div className="topics-wrap">
            {[...topicCounts.entries()].sort((a, b) => b[1] - a[1]).map(([topic, count]) => <span className="topic-chip" key={topic}>{topic}<strong>{count}</strong></span>)}
          </div>
        </div>
        <div className="section-heading" style={{ margin: "18px 0 8px" }}><h3>Saved snippets</h3><span>{snippets.length} clips</span></div>
        {snippets.length ? (
          <div className="topic-grid">
            {snippets.map((snippet) => {
              const call = calls.find((item) => item.callId === snippet.callId);
              return <article className="snippet-card" key={snippet.snippetId}>
                <div className="snippet-title">{snippet.title}</div>
                <div className="snippet-account">{call?.account ?? "Synthetic call"} · {snippet.createdBy}</div>
                <p className="snippet-text">“{snippet.text}”</p>
                <div className="snippet-meta"><span className="tag-list">{snippet.tags.map((tag) => <span className="tag pink" key={tag}>{tag}</span>)}</span><button className="text-button" onClick={() => { setSelectedCallId(snippet.callId); setView("calls"); }} type="button">Open call →</button></div>
              </article>;
            })}
          </div>
        ) : <div className="empty-panel">No snippets saved yet. Open a call and save a transcript highlight.</div>}
      </>
    );
  }

  const nav: { id: View; label: string; icon: string; count?: number }[] = [
    { id: "calls", label: "Calls", icon: "▤", count: calls.length },
    { id: "deals", label: "Deals", icon: "▧", count: deals.length },
    { id: "coaching", label: "Coaching", icon: "◎" },
    { id: "forecast", label: "Forecast", icon: "⌁" },
    { id: "topics", label: "Topics", icon: "✳" },
  ];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">R</div>
          <div className="brand-copy"><div className="brand-name">Revenue room</div><div className="brand-sub">Call intelligence</div></div>
        </div>
        <button className="workspace-switch" type="button">
          <span style={{ alignItems: "center", display: "flex" }}><span className="workspace-glyph">N</span><span><small>Workspace</small><strong>Northstar demo</strong></span></span><span>⌄</span>
        </button>
        <div className="nav-label">Workspace</div>
        <nav aria-label="Main navigation" className="nav-list">
          {nav.map((item) => <button aria-current={view === item.id ? "page" : undefined} className={`nav-item ${view === item.id ? "active" : ""}`} key={item.id} onClick={() => setView(item.id)} type="button"><span className="nav-icon">{item.icon}</span><span className="nav-copy">{item.label}</span>{item.count !== undefined && <span className="nav-count">{item.count}</span>}</button>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="demo-note"><span className="demo-dot" /> Local demo workspace<br />Synthetic records only. Nothing is recorded.</div>
          <div className="profile-row"><span className="profile-avatar">WS</span><div className="profile-copy"><div className="profile-name">Workspace user</div><div className="profile-role">Reference account</div></div></div>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div className="breadcrumbs">Revenue room <span style={{ margin: "0 6px", color: "#b2bac2" }}>/</span><strong>{titleByView[view]}</strong></div>
          <div className="top-actions"><span className="demo-pill">Illustrative simulation</span><span className="top-avatar">WS</span></div>
        </header>
        <div className="page-heading">
          <div><div className="eyebrow">Revenue intelligence · Synthetic data</div><h1>{titleByView[view]}</h1><p className="heading-sub">{view === "calls" ? "Review conversations, capture moments, and connect the dots." : "A locally persisted, fictional workspace for exploration and practice."}</p></div>
          {view === "calls" && <div className="heading-actions"><span className="panel-caption">Updated just now</span></div>}
        </div>
        <div className="simulation-banner"><span className="banner-icon">ⓘ</span><span><strong>Illustrative simulation.</strong> All calls, people, accounts, deal values, and insights are fictional. No audio, transcription service, CRM, email, personal data, or sales prediction is used.</span></div>
        {view === "calls" && renderCalls()}
        {view === "deals" && renderDeals()}
        {view === "coaching" && renderCoaching()}
        {view === "forecast" && renderForecast()}
        {view === "topics" && renderTopics()}
      </main>

      {snippetTarget && (
        <div className="modal-scrim" onMouseDown={(event) => { if (event.target === event.currentTarget) setSnippetTarget(null); }}>
          <form className="modal" onSubmit={(event) => void saveSnippet(event)}>
            <div className="modal-head"><h2>Save transcript snippet</h2><button aria-label="Close dialog" className="icon-button" onClick={() => setSnippetTarget(null)} type="button">×</button></div>
            <p className="modal-sub">This text comes from a fictional, generated transcript.</p>
            <div className="form-grid">
              <div className="form-field full"><label htmlFor="snippet-title">Snippet title</label><input id="snippet-title" maxLength={70} onChange={(event) => setSnippetTitle(event.target.value)} placeholder="Call highlight" value={snippetTitle} /></div>
              <div className="form-field full"><label htmlFor="snippet-text">Selected transcript moment</label><textarea id="snippet-text" readOnly value={snippetTarget.text} /></div>
              <div className="form-field full"><label htmlFor="snippet-tags">Tags · comma separated</label><input id="snippet-tags" maxLength={120} onChange={(event) => setSnippetTags(event.target.value)} value={snippetTags} /></div>
            </div>
            {error && <div className="error-banner">{error}</div>}
            <div className="form-actions"><button className="subtle-button" onClick={() => setSnippetTarget(null)} type="button">Cancel</button><button className="primary-button" disabled={saving} style={{ marginLeft: 8 }} type="submit">{saving ? "Saving…" : "Save snippet"}</button></div>
          </form>
        </div>
      )}
      {dealDraft && (
        <div className="modal-scrim" onMouseDown={(event) => { if (event.target === event.currentTarget) setDealDraft(null); }}>
          <form className="modal" onSubmit={(event) => void saveDeal(event)}>
            <div className="modal-head"><h2>Update deal context</h2><button aria-label="Close dialog" className="icon-button" onClick={() => setDealDraft(null)} type="button">×</button></div>
            <p className="modal-sub">{dealDraft.account} · {dealDraft.name}</p>
            <div className="form-grid">
              <div className="form-field"><label htmlFor="deal-stage">Stage</label><select id="deal-stage" onChange={(event) => setDealDraft({ ...dealDraft, stage: event.target.value })} value={dealDraft.stage}>{stages.map((stage) => <option key={stage}>{stage}</option>)}</select></div>
              <div className="form-field"><label htmlFor="deal-health">Health</label><select id="deal-health" onChange={(event) => setDealDraft({ ...dealDraft, health: event.target.value })} value={dealDraft.health}>{healthOptions.map((health) => <option key={health}>{health}</option>)}</select></div>
              <div className="form-field full"><label htmlFor="deal-risks">Risks · one per line</label><textarea id="deal-risks" maxLength={600} onChange={(event) => setDealRiskText(event.target.value)} value={dealRiskText} /></div>
              <div className="form-field full"><label htmlFor="deal-next-step">Next step</label><textarea id="deal-next-step" maxLength={220} onChange={(event) => setDealDraft({ ...dealDraft, nextStep: event.target.value })} value={dealDraft.nextStep} /></div>
            </div>
            {error && <div className="error-banner">{error}</div>}
            <div className="form-actions"><button className="subtle-button" onClick={() => setDealDraft(null)} type="button">Cancel</button><button className="primary-button" disabled={saving} style={{ marginLeft: 8 }} type="submit">{saving ? "Saving…" : "Save deal"}</button></div>
          </form>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, foot }: { label: string; value: string; foot: string }) {
  return <div className="stat-card"><div className="stat-label">{label}</div><div className="stat-value">{value}</div><div className="stat-foot">{foot}</div></div>;
}
