import { NextResponse } from "next/server";
import { quizBankAvailable, startDailySession } from "@/lib/quiz-service";

export async function POST(req: Request) {
  try {
    if (!(await quizBankAvailable())) {
      return NextResponse.json(
        { error: "Quiz bank not configured. Run npm run bootstrap-quiz-bank." },
        { status: 503 }
      );
    }
    const { playerId } = await req.json();
    if (!playerId?.trim()) {
      return NextResponse.json({ error: "Missing field: playerId" }, { status: 400 });
    }
    const result = await startDailySession(playerId.trim());
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
