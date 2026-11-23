import { NextResponse } from "next/server";
import { completeSession } from "@/lib/quiz-service";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const { playerId } = await req.json();
    if (!playerId?.trim()) {
      return NextResponse.json({ error: "Missing playerId" }, { status: 400 });
    }
    const results = await completeSession(id, playerId.trim());
    return NextResponse.json(results);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
