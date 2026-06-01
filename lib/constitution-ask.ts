import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { getEnv } from "@/lib/env";
import {
  type ConstitutionAIContext,
  getConstitutionContextByArticleNumbers,
  getConstitutionTocText,
  getRelevantConstitutionForAI,
  getValidArticleNumbers,
} from "@/lib/constitution-service";

export type AskProvider = "gemini" | "anthropic" | "search";

export type AskResult = {
  question: string;
  answer: string;
  refs: Array<{ label: string; chap: number; art: number }>;
  provider: AskProvider;
  /** True when AI was skipped (e.g. Gemini quota) and excerpts were returned instead. */
  fallback?: boolean;
};

const SYSTEM_INSTRUCTION = `Kenyan constitutional education assistant. Answer ONLY from the JSON below. 3-4 short sentences, plain English.

End with one line: {"refs":[{"label":"Article X","chap":N,"art":N}]} (max 3 refs, or empty refs if not covered).`;

const ARTICLE_SELECT_INSTRUCTION = `You select Kenya Constitution 2010 articles to answer a citizen's question.

TABLE OF CONTENTS — each line is: article_number|article_title|chapter_number
Match by meaning (e.g. "travel" → articles about movement, leaving Kenya, residence, passports).

Reply with ONLY one JSON line, no markdown:
{"articles":[12,39]}
Pick 1 to 6 valid article numbers from the TOC.`;

function buildAnswerPrompt(question: string, constitution: unknown) {
  return `${SYSTEM_INSTRUCTION}

CONSTITUTION DATA:
${JSON.stringify(constitution)}

USER QUESTION:
${question}`;
}

function buildArticleSelectionPrompt(question: string, toc: string) {
  return `${ARTICLE_SELECT_INSTRUCTION}

${toc}

USER QUESTION:
${question}`;
}

export function parseAskResponse(raw: string): { answer: string; refs: AskResult["refs"] } {
  const jsonMatch = raw.match(/\{"refs":\[.*?\]\}/);
  let refs: AskResult["refs"] = [];
  let answer = raw;
  if (jsonMatch) {
    try {
      refs = JSON.parse(jsonMatch[0]).refs;
    } catch {
      /* ignore malformed refs */
    }
    answer = raw.replace(jsonMatch[0], "").trim();
  }
  return { answer, refs };
}

/** Parse hop-1 model output into article numbers. */
export function parseSelectedArticleNumbers(raw: string, valid?: Set<number>): number[] {
  const jsonMatch = raw.match(/\{"articles"\s*:\s*\[[^\]]*]\s*}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]) as { articles?: unknown };
      if (Array.isArray(parsed.articles)) {
        const nums = parsed.articles
          .map((n) => (typeof n === "number" ? n : parseInt(String(n), 10)))
          .filter((n) => Number.isFinite(n) && n >= 1 && n <= 300);
        if (nums.length > 0) {
          return filterValidArticles(nums, valid);
        }
      }
    } catch {
      /* fall through */
    }
  }

  const fromText = [...raw.matchAll(/\b(\d{1,3})\b/g)]
    .map((m) => parseInt(m[1], 10))
    .filter((n) => n >= 1 && n <= 300);
  return filterValidArticles([...new Set(fromText)], valid);
}

function filterValidArticles(nums: number[], valid?: Set<number>): number[] {
  const unique = [...new Set(nums)];
  if (!valid) return unique.slice(0, 6);
  return unique.filter((n) => valid.has(n)).slice(0, 6);
}

const PLACEHOLDER_KEY_VALUES = new Set([
  "your_anthropic_key_here",
  "your_gemini_key_here",
  "your_key_here",
  "changeme",
  "xxx",
]);

function isConfiguredApiKey(key: string | undefined, minLength = 20): boolean {
  const value = key?.trim();
  if (!value) return false;
  if (value.length < minLength) return false;
  if (PLACEHOLDER_KEY_VALUES.has(value.toLowerCase())) return false;
  if (/^your[_-]/i.test(value)) return false;
  if (/placeholder|example|replace_me/i.test(value)) return false;
  return true;
}

export function resolveAskProvider(): AskProvider | null {
  const preferred = getEnv("AI_PROVIDER")?.toLowerCase();
  const hasGemini = isConfiguredApiKey(getEnv("GEMINI_API_KEY"), 10);
  const hasAnthropic = isConfiguredApiKey(getEnv("ANTHROPIC_API_KEY"), 20);

  if (preferred === "gemini" && hasGemini) return "gemini";
  if (preferred === "anthropic" && hasAnthropic) return "anthropic";
  if (hasGemini) return "gemini";
  if (hasAnthropic) return "anthropic";
  return null;
}

export function getAskConfigStatus() {
  const provider = resolveAskProvider();
  const retrieval = getEnv("ASK_RETRIEVAL")?.toLowerCase() === "keyword" ? "keyword" : "toc";
  const geminiKey = getEnv("GEMINI_API_KEY");
  const anthropicKey = getEnv("ANTHROPIC_API_KEY");
  return {
    configured: provider !== null,
    provider,
    retrieval,
    geminiKeySet: isConfiguredApiKey(geminiKey, 10),
    anthropicKeySet: isConfiguredApiKey(anthropicKey, 20),
    /** AI Studio keys usually start with AIza; helps spot wrong credential type in hosting UI */
    geminiKeyFormatHint:
      geminiKey && !geminiKey.startsWith("AIza")
        ? "GEMINI_API_KEY is set but does not look like a Google AI Studio key (expected AIza…). Create one at aistudio.google.com/apikey"
        : undefined,
  };
}

function useTocRetrieval(): boolean {
  return getEnv("ASK_RETRIEVAL")?.toLowerCase() !== "keyword";
}

/** Lite models first — separate free-tier quotas from gemini-2.0-flash. */
function geminiModelCandidates(): string[] {
  const fromEnv = getEnv("GEMINI_MODEL");
  const defaults = [
    "gemini-2.0-flash-lite",
    "gemini-2.5-flash-lite",
    "gemini-2.0-flash",
    "gemini-2.5-flash",
  ];
  const list = fromEnv ? [fromEnv, ...defaults] : defaults;
  return [...new Set(list)];
}

function parseRetryDelaySeconds(err: unknown): number | null {
  const message = err instanceof Error ? err.message : String(err);
  const match = message.match(/retry in ([\d.]+)s/i);
  if (!match) return null;
  const sec = Math.ceil(parseFloat(match[1]));
  return sec > 0 && sec <= 60 ? sec : null;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isQuotaOrRateLimitError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return /429|quota|rate.?limit|RESOURCE_EXHAUSTED|Too Many Requests/i.test(message);
}

function isModelNotFoundError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return /404|not found|is not supported for generateContent/i.test(message);
}

async function callGemini(prompt: string, maxOutputTokens = 1024): Promise<string> {
  const genAI = new GoogleGenerativeAI(getEnv("GEMINI_API_KEY")!);
  const candidates = geminiModelCandidates();
  let lastErr: unknown;
  let lastQuotaErr: unknown;

  for (const modelName of candidates) {
    const model = genAI.getGenerativeModel({
      model: modelName,
      generationConfig: { maxOutputTokens },
    });
    try {
      const result = await model.generateContent(prompt);
      return result.response.text();
    } catch (err) {
      lastErr = err;
      if (isModelNotFoundError(err)) continue;
      if (isQuotaOrRateLimitError(err)) {
        lastQuotaErr = err;
        const delay = parseRetryDelaySeconds(err);
        if (delay) {
          await sleep((delay + 1) * 1000);
          try {
            const retry = await model.generateContent(prompt);
            return retry.response.text();
          } catch (retryErr) {
            lastQuotaErr = retryErr;
            if (!isQuotaOrRateLimitError(retryErr)) throw retryErr;
          }
        }
        continue;
      }
      throw err;
    }
  }

  if (lastQuotaErr) throw lastQuotaErr;

  const tried = candidates.join(", ");
  const detail = lastErr instanceof Error ? lastErr.message : String(lastErr);
  throw new Error(
    `No valid Gemini model found (tried: ${tried}). ` +
      `Set GEMINI_MODEL=gemini-2.0-flash-lite in .env.local. Details: ${detail}`
  );
}

async function callAnthropic(prompt: string, maxTokens = 1024): Promise<string> {
  const client = new Anthropic({ apiKey: getEnv("ANTHROPIC_API_KEY") });
  const message = await client.messages.create({
    model: getEnv("ANTHROPIC_MODEL") || "claude-sonnet-4-20250514",
    max_tokens: maxTokens,
    messages: [{ role: "user", content: prompt }],
  });
  return (message.content[0] as { type: string; text: string }).text;
}

/** Hop 1: model picks article numbers from TOC only. */
async function selectArticlesFromToc(question: string, provider: AskProvider): Promise<number[]> {
  const [toc, valid] = await Promise.all([getConstitutionTocText(), getValidArticleNumbers()]);
  const prompt = buildArticleSelectionPrompt(question, toc);

  const raw =
    provider === "gemini"
      ? await callGemini(prompt, 256)
      : await callAnthropic(prompt, 256);

  const selected = parseSelectedArticleNumbers(raw, valid);
  if (selected.length > 0) return selected;

  const keywordContext = await getRelevantConstitutionForAI(question);
  return keywordContext.flatMap((ch) => ch.articles.map((a) => a.num)).slice(0, 6);
}

async function resolveConstitutionContext(
  question: string,
  provider: AskProvider
): Promise<ConstitutionAIContext> {
  if (!useTocRetrieval()) {
    return getRelevantConstitutionForAI(question);
  }

  try {
    const articleNums = await selectArticlesFromToc(question, provider);
    const context = await getConstitutionContextByArticleNumbers(articleNums);
    if (context.length > 0 && context.some((ch) => ch.articles.length > 0)) {
      return context;
    }
  } catch (err) {
    if (!isQuotaOrRateLimitError(err)) throw err;
  }

  return getRelevantConstitutionForAI(question);
}

function buildSearchFallbackAnswer(
  question: string,
  chapters: ConstitutionAIContext
): AskResult {
  const refs: AskResult["refs"] = [];
  const lines = [
    "Gemini free-tier limit reached right now, so here are the most relevant articles from the Constitution. Tap a reference to read the full text. You can try AI again in about a minute.",
  ];

  for (const ch of chapters) {
    for (const a of ch.articles) {
      if (refs.length >= 3) break;
      refs.push({
        label: `Article ${a.num}`,
        chap: ch.chapterNum,
        art: a.num,
      });
      const snippet = a.text.slice(0, 200).trim().replace(/\s+/g, " ");
      lines.push(`\nArticle ${a.num} — ${a.title}: ${snippet}…`);
    }
    if (refs.length >= 3) break;
  }

  if (refs.length === 0) {
    lines.push("\nNo matching articles found. Try Browse or rephrase your question.");
  }

  return {
    question,
    answer: lines.join("\n"),
    refs,
    provider: "search",
    fallback: true,
  };
}

export async function askConstitution(question: string): Promise<AskResult> {
  const provider = resolveAskProvider();
  if (!provider) {
    throw new Error(
      "No AI API key configured. Set GEMINI_API_KEY (Google AI Studio) or ANTHROPIC_API_KEY in .env.local"
    );
  }

  const constitution = await resolveConstitutionContext(question, provider);

  if (provider === "gemini") {
    try {
      const raw = await callGemini(buildAnswerPrompt(question, constitution));
      const { answer, refs } = parseAskResponse(raw);
      return { question, answer, refs, provider: "gemini" };
    } catch (err) {
      if (isQuotaOrRateLimitError(err)) {
        return buildSearchFallbackAnswer(question, constitution);
      }
      throw err;
    }
  }

  const raw = await callAnthropic(buildAnswerPrompt(question, constitution));
  const { answer, refs } = parseAskResponse(raw);
  return { question, answer, refs, provider: "anthropic" };
}
