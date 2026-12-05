import { NextRequest, NextResponse } from "next/server";
import { Call } from "@/models/Call";
import { Coaching } from "@/models/Coaching";
import { Deal } from "@/models/Deal";
import { Snippet } from "@/models/Snippet";
import { connectDb } from "@/lib/db";
import { callUpdateSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ callId: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    await connectDb();
    const { callId } = await context.params;
    const call = await Call.findOne({ callId }).lean();
    if (!call) return NextResponse.json({ error: "Call not found" }, { status: 404 });

    const [snippets, coaching, deal] = await Promise.all([
      Snippet.find({ callId }).sort({ createdAt: -1 }).lean(),
      Coaching.find({ callId }).sort({ createdAt: -1 }).lean(),
      call.dealId ? Deal.findOne({ dealId: call.dealId }).lean() : null,
    ]);
    return NextResponse.json({ call, snippets, coaching, deal });
  } catch {
    return NextResponse.json(
      { error: "Call details are unavailable. Check the local MongoDB connection." },
      { status: 503 },
    );
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = callUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid call update" }, { status: 400 });
  }

  try {
    await connectDb();
    const { callId } = await context.params;
    const call = await Call.findOne({ callId });
    if (!call) return NextResponse.json({ error: "Call not found" }, { status: 404 });
    if (parsed.data.dealId) {
      const dealExists = await Deal.exists({ dealId: parsed.data.dealId });
      if (!dealExists) return NextResponse.json({ error: "Deal not found" }, { status: 404 });
    }
    if (parsed.data.dealId !== undefined && parsed.data.dealId !== call.dealId) {
      const previousDealId = call.dealId;
      const nextDealId = parsed.data.dealId;
      if (previousDealId) {
        await Deal.updateOne(
          { dealId: previousDealId },
          {
            $pull: { callIds: callId },
            $push: {
              timeline: {
                date: new Date(),
                label: "Call unlinked",
                detail: `${call.title} was removed from this deal.`,
              },
            },
          },
        );
      }
      if (nextDealId) {
        await Deal.updateOne(
          { dealId: nextDealId },
          {
            $addToSet: { callIds: callId },
            $push: {
              timeline: {
                date: new Date(),
                label: "Call linked",
                detail: `${call.title} was added to this deal.`,
              },
            },
          },
        );
      }
      call.dealId = nextDealId;
    }
    if (parsed.data.tags !== undefined) call.tags = parsed.data.tags;
    await call.save();
    return NextResponse.json({ call });
  } catch {
    return NextResponse.json({ error: "Could not update this call" }, { status: 503 });
  }
}
