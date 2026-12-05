import { NextRequest, NextResponse } from "next/server";
import { Deal } from "@/models/Deal";
import { connectDb } from "@/lib/db";
import { dealUpdateSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ dealId: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = dealUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid deal update" }, { status: 400 });
  }
  try {
    await connectDb();
    const { dealId } = await context.params;
    const deal = await Deal.findOne({ dealId });
    if (!deal) return NextResponse.json({ error: "Deal not found" }, { status: 404 });

    const previousStage = deal.stage;
    const previousHealth = deal.health;
    Object.assign(deal, parsed.data);
    if (parsed.data.stage && parsed.data.stage !== previousStage) {
      deal.timeline.push({
        date: new Date(),
        label: `Stage moved to ${parsed.data.stage}`,
        detail: "Updated in the local reference workspace.",
      });
    } else if (parsed.data.health && parsed.data.health !== previousHealth) {
      deal.timeline.push({
        date: new Date(),
        label: `Health set to ${parsed.data.health}`,
        detail: "Risk status updated in the local reference workspace.",
      });
    } else if (parsed.data.nextStep) {
      deal.timeline.push({
        date: new Date(),
        label: "Next step updated",
        detail: parsed.data.nextStep,
      });
    }
    await deal.save();
    return NextResponse.json({ deal });
  } catch {
    return NextResponse.json({ error: "Could not update this deal" }, { status: 503 });
  }
}
