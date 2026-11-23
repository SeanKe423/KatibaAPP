import type { QuizQuestionRecord } from "./quiz-types";
import { seededShuffle } from "./quiz-utils";

const DAILY_SIZE = 10;
const MCQ_TARGET = 6;
const TF_TARGET = 4;

/** Pick 10 approved questions for a date — no duplicate articles, ~6 MCQ + ~4 T/F */
export function pickDailyQuestionIds(
  approved: QuizQuestionRecord[],
  challengeDate: string,
  recentQuestionIds: number[] = []
): number[] {
  const recentSet = new Set(recentQuestionIds);
  const pool = approved.filter((q) => !recentSet.has(q.id));
  const mcq = pool.filter((q) => q.format === "mcq");
  const tf = pool.filter((q) => q.format === "tf");

  const shuffledMcq = seededShuffle(mcq, `${challengeDate}-mcq`);
  const shuffledTf = seededShuffle(tf, `${challengeDate}-tf`);

  const picked: QuizQuestionRecord[] = [];
  const usedArticles = new Set<number>();

  const tryAdd = (list: QuizQuestionRecord[]) => {
    for (const q of list) {
      if (picked.length >= DAILY_SIZE) break;
      if (usedArticles.has(q.article_num)) continue;
      picked.push(q);
      usedArticles.add(q.article_num);
    }
  };

  tryAdd(shuffledMcq.slice(0, MCQ_TARGET * 3));
  tryAdd(shuffledTf.slice(0, TF_TARGET * 3));

  if (picked.filter((q) => q.format === "mcq").length < MCQ_TARGET) {
    tryAdd(shuffledMcq);
  }
  if (picked.filter((q) => q.format === "tf").length < TF_TARGET) {
    tryAdd(shuffledTf);
  }

  if (picked.length < DAILY_SIZE) {
    const rest = seededShuffle(
      pool.filter((q) => !picked.some((p) => p.id === q.id)),
      `${challengeDate}-rest`
    );
    tryAdd(rest);
  }

  const final = picked.slice(0, DAILY_SIZE);
  return seededShuffle(final, `${challengeDate}-order`).map((q) => q.id);
}

export { DAILY_SIZE, MCQ_TARGET, TF_TARGET };
