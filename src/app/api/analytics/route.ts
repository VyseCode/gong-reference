import { NextRequest, NextResponse } from "next/server";
import { AnalyticsConfig } from "@/models/AnalyticsConfig";
import { Call } from "@/models/Call";
import { Deal } from "@/models/Deal";
import { connectDb } from "@/lib/db";
import { analyticsConfigSchema } from "@/lib/validation";

const defaultWeights: Record<string, number> = {
  Discovery: 0.15,
  Evaluation: 0.3,
  Proposal: 0.5,
  Negotiation: 0.7,
  "Closed won": 1,
};

export async function GET() {
  try {
    await connectDb();
    const config =
      (await AnalyticsConfig.findOne({ configId: "workspace-default" }).lean()) ??
      { windowDays: 30, stageWeights: defaultWeights };
    const windowDays = config.windowDays ?? 30;
    const since = new Date(Date.now() - windowDays * 86_400_000);
    const [calls, deals] = await Promise.all([
      Call.find({ happenedAt: { $gte: since } }).sort({ happenedAt: -1 }).lean(),
      Deal.find().sort({ closeDate: 1 }).lean(),
    ]);

    const topicCounts = new Map<string, number>();
    for (const call of calls) {
      for (const topic of call.metrics.topics) {
        topicCounts.set(topic, (topicCounts.get(topic) ?? 0) + 1);
      }
    }
    const stageCounts = new Map<string, number>();
    for (const deal of deals) {
      stageCounts.set(deal.stage, (stageCounts.get(deal.stage) ?? 0) + 1);
    }
    const weights = {
      ...defaultWeights,
      ...(config.stageWeights as Record<string, number> | undefined),
    };
    const totalPipeline = deals.reduce((sum, deal) => sum + deal.amount, 0);
    const illustrativePipeline = deals.reduce(
      (sum, deal) => sum + deal.amount * (weights[deal.stage] ?? 0),
      0,
    );

    return NextResponse.json({
      windowDays,
      callCount: calls.length,
      dealCount: deals.length,
      totalPipeline,
      illustrativePipeline: Math.round(illustrativePipeline),
      averageRepTalk:
        calls.length > 0
          ? Math.round(calls.reduce((sum, call) => sum + call.metrics.repTalk, 0) / calls.length)
          : 0,
      averageQuestions:
        calls.length > 0
          ? Math.round(calls.reduce((sum, call) => sum + call.metrics.questions, 0) / calls.length)
          : 0,
      stageWeights: weights,
      topics: [...topicCounts.entries()]
        .map(([topic, count]) => ({ topic, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 6),
      stages: [...stageCounts.entries()].map(([stage, count]) => ({ stage, count })),
    });
  } catch {
    return NextResponse.json(
      { error: "Analytics are unavailable. Check the local MongoDB connection." },
      { status: 503 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = analyticsConfigSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid analytics configuration" }, { status: 400 });
  }
  try {
    await connectDb();
    const current = parsed.data.stageWeights
      ? await AnalyticsConfig.findOne({ configId: "workspace-default" }).lean()
      : null;
    const insertDefaults: Record<string, unknown> = {
      configId: "workspace-default",
    };
    if (!parsed.data.stageWeights) insertDefaults.stageWeights = defaultWeights;
    const update: {
      $set: Record<string, unknown>;
      $setOnInsert: Record<string, unknown>;
    } = {
      $set: {},
      $setOnInsert: insertDefaults,
    };
    if (parsed.data.windowDays !== undefined) update.$set.windowDays = parsed.data.windowDays;
    if (parsed.data.stageWeights) {
      update.$set.stageWeights = {
        ...defaultWeights,
        ...(current?.stageWeights as Record<string, number> | undefined),
        ...parsed.data.stageWeights,
      };
    }
    await AnalyticsConfig.findOneAndUpdate(
      { configId: "workspace-default" },
      update,
      {
        upsert: true,
        setDefaultsOnInsert: true,
      },
    );
    return NextResponse.json({ saved: true });
  } catch {
    return NextResponse.json({ error: "Could not save analytics settings" }, { status: 503 });
  }
}
