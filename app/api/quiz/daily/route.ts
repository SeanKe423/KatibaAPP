import { NextResponse } from "next/server";
import { getDailyChallengePublic, quizBankAvailable } from "@/lib/quiz-service";

export async function GET() {
  try {
    if (!(await quizBankAvailable())) {
      return NextResponse.json(
        { error: "Quiz bank not configured. Run npm run bootstrap-quiz-bank." },
        { status: 503 }
      );
    }
    const challenge = await getDailyChallengePublic();
    return NextResponse.json(challenge);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
