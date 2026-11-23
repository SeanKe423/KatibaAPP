import { NextResponse } from "next/server";
import { submitAnswer } from "@/lib/quiz-service";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const { playerId, questionId, chosen } = await req.json();
    if (!playerId?.trim() || questionId == null || !chosen?.trim()) {
      return NextResponse.json({ error: "Missing playerId, questionId, or chosen" }, { status: 400 });
    }
    const result = await submitAnswer(id, playerId.trim(), Number(questionId), chosen.trim());
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const status = /already answered|not found|not active/i.test(message) ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
