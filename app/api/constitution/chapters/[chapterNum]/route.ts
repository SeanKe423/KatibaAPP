import { NextResponse } from "next/server";
import { getArticlesByChapter } from "@/lib/constitution-service";

export async function GET(_req: Request, { params }: { params: Promise<{ chapterNum: string }> }) {
  const { chapterNum } = await params;
  try {
    const articles = await getArticlesByChapter(parseInt(chapterNum));
    if (!articles.length) return NextResponse.json({ error: "Chapter not found" }, { status: 404 });
    return NextResponse.json(articles);
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
