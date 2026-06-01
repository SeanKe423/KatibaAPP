import { NextResponse } from "next/server";
import { getAskConfigStatus } from "@/lib/constitution-ask";
import { getCacheInfo } from "@/lib/constitution-service";

export async function GET() {
  const ask = getAskConfigStatus();
  const cache = await getCacheInfo();
  return NextResponse.json({
    ask,
    constitution: cache,
    hint: !ask.configured
      ? "Set GEMINI_API_KEY (or ANTHROPIC_API_KEY) in your host’s environment variables, enable Production, then redeploy. .env.local is not uploaded to Vercel."
      : undefined,
  });
}
