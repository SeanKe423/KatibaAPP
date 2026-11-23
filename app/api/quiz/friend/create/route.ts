import { NextResponse } from "next/server";
import { createFriendSession, quizBankAvailable } from "@/lib/quiz-service";

export async function POST(req: Request) {
  try {
    if (!(await quizBankAvailable())) {
      return NextResponse.json({ error: "Quiz bank not configured." }, { status: 503 });
    }
    const { playerId } = await req.json();
    if (!playerId?.trim()) {
      return NextResponse.json({ error: "Missing field: playerId" }, { status: 400 });
    }
    const result = await createFriendSession(playerId.trim());
    const origin = new URL(req.url).origin;
    return NextResponse.json({
      ...result,
      shareUrl: `${origin}/play/${result.code}`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
