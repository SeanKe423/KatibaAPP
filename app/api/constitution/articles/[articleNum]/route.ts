import { NextResponse } from "next/server";
import { getArticle, getArticleAmendmentHistory } from "@/lib/constitution-service";

export async function GET(_req: Request, { params }: { params: Promise<{ articleNum: string }> }) {
  const { articleNum } = await params;
  try {
    const article = await getArticle(parseInt(articleNum));
    if (!article) return NextResponse.json({ error: "Article not found" }, { status: 404 });
    const history = await getArticleAmendmentHistory(article.chapter_num, parseInt(articleNum));
    return NextResponse.json({ ...article, wasAmended: history.length > 0, amendmentHistory: history });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
