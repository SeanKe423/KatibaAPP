import { pickDailyQuestionIds } from "../lib/quiz-daily-picker";
import { presentQuestion } from "../lib/quiz-utils";
import bank from "../lib/quiz-bank.json";
import type { QuizQuestionRecord } from "../lib/quiz-types";

const approved = (bank as QuizQuestionRecord[]).filter((q) => q.status === "approved");
const daily = pickDailyQuestionIds(approved, "2026-11-23", []);
const friend1 = pickDailyQuestionIds(approved, "friend-x", daily);
const friend2 = pickDailyQuestionIds(approved, "friend-y", [...daily, ...friend1]);
const overlap = (a: number[], b: number[]) => a.filter((id) => b.includes(id)).length;
console.log("approved", approved.length);
console.log("daily", daily.join(","));
console.log("f1 overlap daily", overlap(friend1, daily), friend1.join(","));
console.log("f2 overlap f1", overlap(friend2, friend1), "daily", overlap(friend2, daily));
const mcq = approved.filter((q) => q.format === "mcq");
const counts: Record<string, number> = { a: 0, b: 0, c: 0, d: 0 };
let allA = 0;
for (let n = 0; n < 40; n++) {
  const session = `sess-${n}-4724649c-c718-4053-a965-8be2f005052c`;
  let aOnly = true;
  for (const q of mcq) {
    const letter = presentQuestion(q, session).correct_answer;
    counts[letter] = (counts[letter] ?? 0) + 1;
    if (letter !== "a") aOnly = false;
  }
  if (aOnly) allA++;
}
console.log("letter counts", counts, "sessions all A", allA);
