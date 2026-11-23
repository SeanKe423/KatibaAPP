import { NextResponse } from "next/server";
import { getSessionResults } from "@/lib/quiz-service";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const playerId = new URL(req.url).searchParams.get("playerId");
  if (!playerId?.trim()) {
    return NextResponse.json({ error: "Missing playerId" }, { status: 400 });
  }
  try {
    const results = await getSessionResults(id, playerId.trim());
    return NextResponse.json(results);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 404 });
  }
}
