import { NextResponse } from "next/server";
import { askConstitution, getAskConfigStatus, resolveAskProvider } from "@/lib/constitution-ask";

const ASK_NOT_CONFIGURED =
  "Ask is not configured on the server. In Vercel: Project → Settings → Environment Variables → add GEMINI_API_KEY (from aistudio.google.com/apikey), check Production, then Redeploy. Local .env.local is not deployed.";

export async function POST(req: Request) {
  const { question } = await req.json();
  if (!question?.trim()) {
    return NextResponse.json({ error: "Missing field: question" }, { status: 400 });
  }

  if (!resolveAskProvider()) {
    const status = getAskConfigStatus();
    return NextResponse.json(
      {
        error: ASK_NOT_CONFIGURED,
        geminiKeyFormatHint: status.geminiKeyFormatHint,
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
          ? "Invalid AI API key on the server. Update GEMINI_API_KEY in your host’s environment variables (use a key from aistudio.google.com/apikey) and redeploy."
          : message,
      },
      { status: isAuth ? 401 : isQuota ? 429 : isNotFound ? 404 : 500 }
    );
  }
}
