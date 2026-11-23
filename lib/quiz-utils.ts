import type { QuizFormat, QuizQuestionPublic, QuizQuestionRecord } from "./quiz-types";

/** Calendar date YYYY-MM-DD in Africa/Nairobi */
export function todayNairobi(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi" }).format(new Date());
}

export function last7DatesNairobi(): string[] {
  const dates: string[] = [];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() - i);
    dates.push(new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi" }).format(d));
  }
  return dates;
}

/** Deterministic seeded shuffle (Fisher-Yates) */
export function seededShuffle<T>(items: T[], seed: string): T[] {
  const arr = [...items];
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (Math.imul(31, h) + seed.charCodeAt(i)) | 0;
  }
  const rand = () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function hashPrompt(prompt: string): string {
  let h = 0;
  for (let i = 0; i < prompt.length; i++) {
    h = (Math.imul(31, h) + prompt.charCodeAt(i)) | 0;
  }
  return String(h >>> 0);
}

export function generateFriendCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

const CHOICE_IDS = ["a", "b", "c", "d", "e", "f", "g", "h"];

/**
 * Move the correct multiple-choice option to a random letter.
 * The shuffle is seeded by the session so both players, resume, and grading see the same order.
 */
export function presentQuestion(q: QuizQuestionRecord, sessionId: string): QuizQuestionRecord {
  if (q.format !== "mcq" || !q.options || q.options.length < 2) return q;
  const shuffled = seededShuffle(q.options, `${sessionId}:q${q.id}`);
  const options = shuffled.map((opt, i) => ({
    id: CHOICE_IDS[i] ?? String(i + 1),
    text: opt.text,
  }));
  const correctText = q.options.find(
    (o) => o.id.trim().toLowerCase() === q.correct_answer.trim().toLowerCase()
  )?.text;
  const correctId = options.find((o) => o.text === correctText)?.id ?? q.correct_answer;
  return { ...q, options, correct_answer: correctId };
}

export function toPublicQuestion(q: QuizQuestionRecord): QuizQuestionPublic {
  return {
    id: q.id,
    format: q.format,
    prompt: q.prompt,
    options: q.options,
    article_num: q.article_num,
    chapter_num: q.chapter_num,
  };
}

export function gradeAnswer(q: QuizQuestionRecord, chosen: string): boolean {
  const normalized = chosen.trim().toLowerCase();
  const correct = q.correct_answer.trim().toLowerCase();
  return normalized === correct;
}
