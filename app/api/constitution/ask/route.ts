import { NextResponse } from "next/server";
import { askConstitution, resolveAskProvider } from "@/lib/constitution-ask";

export async function POST(req: Request) {
  const { question } = await req.json();
  if (!question?.trim()) {
    return NextResponse.json({ error: "Missing field: question" }, { status: 400 });
  }

  if (!resolveAskProvider()) {
    return NextResponse.json(
      {
        error:
          "Ask is not configured. Add GEMINI_API_KEY to .env.local (free tier at aistudio.google.com/apikey) or ANTHROPIC_API_KEY for Claude.",
      },
      { status: 503 }
    );
  }

  try {
    const result = await askConstitution(question);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const isAuth =
      /invalid x-api-key|authentication|401|API key not valid|PERMISSION_DENIED/i.test(message);
    const isQuota = /quota|rate limit|429|Too Many Requests/i.test(message);
    const isNotFound = /404|not found|No valid Gemini model/i.test(message);
    return NextResponse.json(
      {
        error: isAuth
          ? "Invalid or missing AI API key. Set a real GEMINI_API_KEY in .env.local (from aistudio.google.com/apikey) and restart the dev server."
          : message,
      },
      { status: isAuth ? 401 : isQuota ? 429 : isNotFound ? 404 : 500 }
    );
  }
}
