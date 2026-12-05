import { NextResponse } from "next/server";
import { Deal } from "@/models/Deal";
import { connectDb } from "@/lib/db";

export async function GET() {
  try {
    await connectDb();
    const deals = await Deal.find().sort({ closeDate: 1 }).lean();
    return NextResponse.json({ deals });
  } catch {
    return NextResponse.json({ error: "Deal board is unavailable" }, { status: 503 });
  }
}
