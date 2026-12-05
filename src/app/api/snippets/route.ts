import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { Call } from "@/models/Call";
import { Snippet } from "@/models/Snippet";
import { connectDb } from "@/lib/db";
import { snippetCreateSchema } from "@/lib/validation";

export async function GET(request: NextRequest) {
  const callId = request.nextUrl.searchParams.get("callId");
  if (callId && callId.length > 80) {
    return NextResponse.json({ error: "Invalid call filter" }, { status: 400 });
  }
  try {
    await connectDb();
    const snippets = await Snippet.find(callId ? { callId } : {})
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return NextResponse.json({ snippets });
  } catch {
    return NextResponse.json({ error: "Snippets are unavailable" }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = snippetCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a title, snippet, and valid tags" }, { status: 400 });
  }
  try {
    await connectDb();
    const callExists = await Call.exists({ callId: parsed.data.callId });
    if (!callExists) return NextResponse.json({ error: "Call not found" }, { status: 404 });
    const snippet = await Snippet.create({
      ...parsed.data,
      snippetId: `snippet-${randomUUID()}`,
      createdBy: "Workspace user",
    });
    return NextResponse.json({ snippet }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Could not save this snippet" }, { status: 503 });
  }
}
