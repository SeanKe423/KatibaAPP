// lib/constitution-service.ts
// Service layer: tries DB first, falls back to hardcoded data.
// This means the app works immediately even without a database.

import { CONSTITUTION, type Article, type Chapter } from "./constitution-data";

let pool: import("pg").Pool | null = null;

async function getPool() {
  if (!process.env.DATABASE_URL) return null;
  if (!pool) {
    const { default: p } = await import("./db");
    pool = p;
  }
  return pool;
}

async function dbAvailable(): Promise<boolean> {
  const p = await getPool();
  if (!p) return false;
  try {
    await p.query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}

// ─── Chapters ────────────────────────────────────────────────────────────────

export async function getChapters() {
  if (await dbAvailable()) {
    try {
      const p = await getPool();
      const { rows } = await p!.query(`
        SELECT chapter_num, chapter_title, COUNT(*) AS article_count
        FROM articles WHERE is_current = TRUE
        GROUP BY chapter_num, chapter_title ORDER BY chapter_num
      `);
      if (rows.length > 0) return rows;
    } catch { /* fall through */ }
  }
  return CONSTITUTION.map((c) => ({
    chapter_num: c.num,
    chapter_title: c.title,
    article_count: c.articles.length,
  }));
}

export async function getArticlesByChapter(chapterNum: number) {
  if (await dbAvailable()) {
    try {
      const p = await getPool();
      const { rows } = await p!.query(
        `SELECT article_num, article_title, content_html, content_text
         FROM articles WHERE is_current = TRUE AND chapter_num = $1
         ORDER BY article_num`,
        [chapterNum]
      );
      if (rows.length > 0) return rows;
    } catch { /* fall through */ }
  }
  const chapter = CONSTITUTION.find((c) => c.num === chapterNum);
  if (!chapter) return [];
  return chapter.articles.map((a) => ({
    article_num: a.num,
    article_title: a.title,
    content_html: `<p>${a.text}</p>`,
    content_text: a.text,
  }));
}

// ─── Single article ───────────────────────────────────────────────────────────

export async function getArticle(articleNum: number) {
  if (await dbAvailable()) {
    try {
      const p = await getPool();
      const { rows } = await p!.query(
        `SELECT chapter_num, chapter_title, article_num, article_title,
                content_html, content_text, expression_date
         FROM articles WHERE is_current = TRUE AND article_num = $1 LIMIT 1`,
        [articleNum]
      );
      if (rows.length > 0) return rows[0];
    } catch { /* fall through */ }
  }
  for (const chapter of CONSTITUTION) {
    const article = chapter.articles.find((a) => a.num === articleNum);
    if (article) {
      return {
        chapter_num: chapter.num,
        chapter_title: chapter.title,
        article_num: article.num,
        article_title: article.title,
        content_html: `<p>${article.text}</p>`,
        content_text: article.text,
        expression_date: "2010-09-03",
      };
    }
  }
  return null;
}

// ─── Search ───────────────────────────────────────────────────────────────────

export async function searchArticles(query: string) {
  if (await dbAvailable()) {
    try {
      const p = await getPool();
      const { rows } = await p!.query(
        `SELECT chapter_num, chapter_title, article_num, article_title,
                left(content_text, 220) AS excerpt,
                ts_rank(to_tsvector('english', content_text), plainto_tsquery('english', $1)) AS rank
         FROM articles
         WHERE is_current = TRUE
           AND to_tsvector('english', content_text) @@ plainto_tsquery('english', $1)
         ORDER BY rank DESC LIMIT 20`,
        [query]
      );
      if (rows.length > 0) return rows;
    } catch { /* fall through */ }
  }
  const q = query.toLowerCase().trim();
  const terms = q.split(/\s+/).filter((t) => t.length >= 3);
  const searchTerms = terms.length > 0 ? terms : [q];
  const results: Array<{
    chapter_num: number; chapter_title: string;
    article_num: number; article_title: string; excerpt: string; rank: number;
  }> = [];
  for (const chapter of CONSTITUTION) {
    for (const article of chapter.articles) {
      const titleLower = article.title.toLowerCase();
      const haystack = (article.title + " " + article.text).toLowerCase();
      let rank = 0;
      let firstIdx = -1;
      for (const term of searchTerms) {
        if (!haystack.includes(term)) continue;
        rank += titleLower.includes(term) ? 2 : 1;
        if (firstIdx < 0) firstIdx = haystack.indexOf(term);
      }
      if (rank > 0) {
        const start = Math.max(0, firstIdx - 60);
        results.push({
          chapter_num: chapter.num,
          chapter_title: chapter.title,
          article_num: article.num,
          article_title: article.title,
          excerpt: "..." + article.text.slice(start, start + 200) + "...",
          rank,
        });
      }
    }
  }
  return results.sort((a, b) => b.rank - a.rank).slice(0, 20);
}

// ─── AI context ───────────────────────────────────────────────────────────────

export type ConstitutionAIContext = Array<{
  chapterNum: number;
  chapterTitle: string;
  articles: Array<{ num: number; title: string; text: string }>;
}>;

const AI_STOP_WORDS = new Set([
  "the", "and", "for", "are", "was", "were", "what", "when", "where", "which",
  "who", "how", "does", "did", "can", "could", "would", "should", "have", "has",
  "had", "this", "that", "with", "from", "into", "about", "under", "kenya", "kenyan",
  "citizen", "citizens", "constitution", "article", "articles", "chapter", "say", "says",
]);

const AI_MAX_ARTICLES = 6;
const AI_MAX_ARTICLE_CHARS = 900;

function extractAskSearchTerms(question: string): string[] {
  const words = (question.toLowerCase().match(/\b[\w'-]{3,}\b/g) || []).filter(
    (w) => !AI_STOP_WORDS.has(w)
  );
  return [...new Set(words)].slice(0, 8);
}

let tocCache: { text: string; valid: Set<number> } | null = null;

async function buildTocCache(): Promise<{ text: string; valid: Set<number> }> {
  if (tocCache) return tocCache;

  const lines: string[] = [];
  const valid = new Set<number>();

  if (await dbAvailable()) {
    try {
      const p = await getPool();
      const { rows } = await p!.query(
        `SELECT article_num, article_title, chapter_num
         FROM articles WHERE is_current = TRUE
         ORDER BY chapter_num, article_num`
      );
      if (rows.length > 0) {
        for (const row of rows) {
          valid.add(row.article_num);
          const title = String(row.article_title).replace(/\|/g, " ");
          lines.push(`${row.article_num}|${title}|${row.chapter_num}`);
        }
        tocCache = { text: lines.join("\n"), valid };
        return tocCache;
      }
    } catch { /* fall through */ }
  }

  for (const chapter of CONSTITUTION) {
    for (const article of chapter.articles) {
      valid.add(article.num);
      const title = article.title.replace(/\|/g, " ");
      lines.push(`${article.num}|${title}|${chapter.num}`);
    }
  }

  tocCache = { text: lines.join("\n"), valid };
  return tocCache;
}

/** Compact TOC for hop-1 article selection: `article_num|title|chapter_num` per line. */
export async function getConstitutionTocText(): Promise<string> {
  return (await buildTocCache()).text;
}

export async function getValidArticleNumbers(): Promise<Set<number>> {
  return (await buildTocCache()).valid;
}

/** Load full article text for hop-2 answering (truncated per article). */
export async function getConstitutionContextByArticleNumbers(
  articleNums: number[]
): Promise<ConstitutionAIContext> {
  const unique = [...new Set(articleNums)].slice(0, AI_MAX_ARTICLES);
  const chapters = new Map<
    number,
    { chapterNum: number; chapterTitle: string; articles: Array<{ num: number; title: string; text: string }> }
  >();

  for (const num of unique) {
    const art = await getArticle(num);
    if (!art) continue;
    let text = art.content_text || "";
    if (text.length > AI_MAX_ARTICLE_CHARS) {
      text = `${text.slice(0, AI_MAX_ARTICLE_CHARS)}… [truncated]`;
    }
    if (!chapters.has(art.chapter_num)) {
      chapters.set(art.chapter_num, {
        chapterNum: art.chapter_num,
        chapterTitle: art.chapter_title,
        articles: [],
      });
    }
    chapters.get(art.chapter_num)!.articles.push({
      num: art.article_num,
      title: art.article_title,
      text,
    });
  }

  return Array.from(chapters.values()).sort((a, b) => a.chapterNum - b.chapterNum);
}

/** Keyword search fallback when TOC selection is unavailable. */
export async function getRelevantConstitutionForAI(question: string) {
  const terms = extractAskSearchTerms(question);
  const scores = new Map<number, number>();

  const addHits = (hits: Awaited<ReturnType<typeof searchArticles>>) => {
    for (const h of hits) {
      scores.set(h.article_num, (scores.get(h.article_num) || 0) + h.rank);
    }
  };

  for (const term of terms) {
    addHits(await searchArticles(term));
  }
  if (scores.size < 3 && terms.length > 1) {
    addHits(await searchArticles(terms.slice(0, 4).join(" ")));
  }

  if (/\b(rights?|family|families|child|children|marriage|parent|parents)\b/i.test(question)) {
    addHits(await searchArticles("family"));
    for (const n of [19, 43, 45, 46, 47, 53]) {
      scores.set(n, (scores.get(n) || 0) + 2);
    }
  }

  let articleNums = [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, AI_MAX_ARTICLES)
    .map(([n]) => n);

  if (articleNums.length === 0) {
    articleNums = [19, 43, 45];
  }

  return getConstitutionContextByArticleNumbers(articleNums);
}

export async function getConstitutionForAI() {
  if (await dbAvailable()) {
    try {
      const p = await getPool();
      const { rows } = await p!.query(
        `SELECT chapter_num, chapter_title, article_num, article_title, content_text
         FROM articles WHERE is_current = TRUE ORDER BY chapter_num, article_num`
      );
      if (rows.length > 0) {
        const map = new Map<number, { chapterNum: number; chapterTitle: string; articles: Array<{num: number; title: string; text: string}> }>();
        for (const row of rows) {
          if (!map.has(row.chapter_num)) {
            map.set(row.chapter_num, { chapterNum: row.chapter_num, chapterTitle: row.chapter_title, articles: [] });
          }
          map.get(row.chapter_num)!.articles.push({ num: row.article_num, title: row.article_title, text: row.content_text });
        }
        return Array.from(map.values());
      }
    } catch { /* fall through */ }
  }
  return CONSTITUTION.map((c) => ({
    chapterNum: c.num,
    chapterTitle: c.title,
    articles: c.articles.map((a) => ({ num: a.num, title: a.title, text: a.text })),
  }));
}

// ─── Amendment history ────────────────────────────────────────────────────────

export async function getRecentAmendments(limit = 10) {
  if (await dbAvailable()) {
    try {
      const p = await getPool();
      const { rows } = await p!.query(
        `SELECT chapter_num, article_num, article_title, previous_date, new_date, detected_at
         FROM amendment_history ORDER BY detected_at DESC LIMIT $1`,
        [limit]
      );
      return rows;
    } catch { /* fall through */ }
  }
  return [];
}

export async function getArticleAmendmentHistory(chapterNum: number, articleNum: number) {
  if (await dbAvailable()) {
    try {
      const p = await getPool();
      const { rows } = await p!.query(
        `SELECT previous_date, new_date, previous_content, new_content, detected_at
         FROM amendment_history WHERE chapter_num = $1 AND article_num = $2 ORDER BY new_date DESC`,
        [chapterNum, articleNum]
      );
      return rows;
    } catch { /* fall through */ }
  }
  return [];
}

// ─── Cache info ───────────────────────────────────────────────────────────────

export async function getCacheInfo() {
  if (await dbAvailable()) {
    try {
      const p = await getPool();
      const { rows } = await p!.query(
        `SELECT expression_date, COUNT(*) AS article_count, MAX(fetched_at) AS last_synced
         FROM articles WHERE is_current = TRUE GROUP BY expression_date`
      );
      if (rows.length > 0) return { ...rows[0], source: "database" };
    } catch { /* fall through */ }
  }
  const count = CONSTITUTION.reduce((sum, c) => sum + c.articles.length, 0);
  return { expression_date: "2010-09-03", article_count: count, last_synced: null, source: "hardcoded" };
}
