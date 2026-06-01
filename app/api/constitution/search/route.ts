import { NextResponse } from "next/server";
import { searchArticles } from "@/lib/constitution-service";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const query = searchParams.get("q")?.trim();
  if (!query) return NextResponse.json({ error: "Missing query parameter: q" }, { status: 400 });
  try {
    const results = await searchArticles(query);
    return NextResponse.json({ query, count: results.length, results });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
