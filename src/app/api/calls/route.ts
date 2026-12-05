import { NextRequest, NextResponse } from "next/server";
import { Call } from "@/models/Call";
import { connectDb } from "@/lib/db";
import { callQuerySchema } from "@/lib/validation";

export async function GET(request: NextRequest) {
  const parsed = callQuerySchema.safeParse({
    q: request.nextUrl.searchParams.get("q") ?? undefined,
    account: request.nextUrl.searchParams.get("account") ?? undefined,
    owner: request.nextUrl.searchParams.get("owner") ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid call filters" }, { status: 400 });
  }

  try {
    await connectDb();
    const filter: Record<string, unknown> = {};
    if (parsed.data.owner) filter.owner = parsed.data.owner;
    if (parsed.data.account) filter.account = parsed.data.account;
    if (parsed.data.q) {
      const escaped = parsed.data.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const search = new RegExp(escaped, "i");
      filter.$or = [
        { title: search },
        { account: search },
        { owner: search },
        { outcome: search },
        { summary: search },
        { tags: search },
        { "metrics.topics": search },
        { "transcript.text": search },
      ];
    }

    const calls = await Call.find(filter)
      .sort({ happenedAt: -1 })
      .limit(80)
      .lean();
    return NextResponse.json({ calls, total: calls.length });
  } catch {
    return NextResponse.json(
      { error: "Call library is unavailable. Check the local MongoDB connection." },
      { status: 503 },
    );
  }
}
