import { connectDb } from "../src/lib/db";
import { AnalyticsConfig } from "../src/models/AnalyticsConfig";
import { Call } from "../src/models/Call";
import { Coaching } from "../src/models/Coaching";
import { Deal } from "../src/models/Deal";
import { Snippet } from "../src/models/Snippet";
import {
  seedCalls,
  seedCoaching,
  seedDeals,
  seedSnippets,
} from "../src/data/seed-data";

async function seed() {
  await connectDb();

  for (const call of seedCalls) {
    await Call.findOneAndUpdate(
      { callId: call.callId },
      { $setOnInsert: call },
      { upsert: true, setDefaultsOnInsert: true },
    );
  }
  for (const deal of seedDeals) {
    await Deal.findOneAndUpdate(
      { dealId: deal.dealId },
      { $setOnInsert: deal },
      { upsert: true, setDefaultsOnInsert: true },
    );
  }
  for (const coaching of seedCoaching) {
    await Coaching.findOneAndUpdate(
      { coachingId: coaching.coachingId },
      { $setOnInsert: coaching },
      { upsert: true, setDefaultsOnInsert: true },
    );
  }
  for (const snippet of seedSnippets) {
    await Snippet.findOneAndUpdate(
      { snippetId: snippet.snippetId },
      { $setOnInsert: snippet },
      { upsert: true, setDefaultsOnInsert: true },
    );
  }
  await AnalyticsConfig.findOneAndUpdate(
    { configId: "workspace-default" },
    {
      $setOnInsert: {
        configId: "workspace-default",
        windowDays: 30,
        stageWeights: {
          Discovery: 0.15,
          Evaluation: 0.3,
          Proposal: 0.5,
          Negotiation: 0.7,
          "Closed won": 1,
        },
      },
    },
    { upsert: true, setDefaultsOnInsert: true },
  );

  const counts = {
    calls: await Call.countDocuments(),
    deals: await Deal.countDocuments(),
    snippets: await Snippet.countDocuments(),
    coaching: await Coaching.countDocuments(),
    analyticsConfigs: await AnalyticsConfig.countDocuments(),
  };
  console.log(`Seed complete: ${JSON.stringify(counts)}`);
  await connectDb().then((connection) => connection.disconnect());
}

seed().catch((error: unknown) => {
  console.error("Seed failed:", error);
  process.exitCode = 1;
});
