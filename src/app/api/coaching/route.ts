import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { Call } from "@/models/Call";
import { Coaching } from "@/models/Coaching";
import { connectDb } from "@/lib/db";
import { coachingCreateSchema } from "@/lib/validation";

export async function GET(request: NextRequest) {
  const callId = request.nextUrl.searchParams.get("callId");
  if (callId && callId.length > 80) {
    return NextResponse.json({ error: "Invalid call filter" }, { status: 400 });
  }
  try {
    await connectDb();
    const coaching = await Coaching.find(callId ? { callId } : {})
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return NextResponse.json({ coaching });
  } catch {
    return NextResponse.json({ error: "Coaching notes are unavailable" }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = coachingCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Add at least one valid scorecard dimension" }, { status: 400 });
  }
  try {
    await connectDb();
    const call = await Call.findOne({ callId: parsed.data.callId }).lean();
    if (!call) return NextResponse.json({ error: "Call not found" }, { status: 404 });
    const overallScore =
      Math.round(
        (parsed.data.dimensions.reduce((sum, dimension) => sum + dimension.score, 0) /
          parsed.data.dimensions.length) *
          10,
      ) / 10;
    const coaching = await Coaching.create({
      ...parsed.data,
      coachingId: `coach-${randomUUID()}`,
      rep: call.owner,
      overallScore,
    });
    return NextResponse.json({ coaching }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Could not save this coaching note" }, { status: 503 });
  }
}
