import { NextResponse } from "next/server";
import { joinFriendSession, quizBankAvailable } from "@/lib/quiz-service";

export async function POST(req: Request) {
  try {
    if (!(await quizBankAvailable())) {
      return NextResponse.json({ error: "Quiz bank not configured." }, { status: 503 });
    }
    const { playerId, code } = await req.json();
    if (!playerId?.trim() || !code?.trim()) {
      return NextResponse.json({ error: "Missing playerId or code" }, { status: 400 });
    }
    const result = await joinFriendSession(String(code).trim(), playerId.trim());
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const status = /invalid|expired|two players/i.test(message) ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
