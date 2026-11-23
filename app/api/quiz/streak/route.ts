import { NextResponse } from "next/server";
import { getStreak } from "@/lib/quiz-service";

export async function GET(req: Request) {
  const playerId = new URL(req.url).searchParams.get("playerId");
  if (!playerId?.trim()) {
    return NextResponse.json({ error: "Missing playerId" }, { status: 400 });
  }
  try {
    const streak = await getStreak(playerId.trim());
    return NextResponse.json(streak);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
