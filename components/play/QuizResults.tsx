"use client";
import type { QuizSessionResults } from "@/lib/quiz-types";

type Props = {
  results: QuizSessionResults;
  playerId: string;
  onOpenArticle: (chap: number, art: number) => void;
  onPlayAgain?: () => void;
};

export default function QuizResults({ results, playerId, onOpenArticle, onPlayAgain }: Props) {
  const pct = Math.round((results.score / results.total) * 100);

  return (
    <div className="quiz-results">
      <div className="quiz-results-hero">
        <div className="quiz-results-score">{results.score}/{results.total}</div>
        <p className="quiz-results-pct">{pct}% correct</p>
        {results.mode === "daily" && (
          <p style={{ fontSize: 13, color: "var(--ink-mid)", marginTop: 4 }}>Daily Challenge complete</p>
        )}
      </div>

      {results.players && results.players.length > 1 && (
        <div className="quiz-friend-compare">
          <h3>Challenge results</h3>
          {results.players.map((p) => (
            <div
              key={p.playerId}
              className={`quiz-friend-row${p.playerId === playerId ? " quiz-friend-row--you" : ""}`}
            >
              <span>{p.playerId === playerId ? "You" : "Friend"}</span>
              <span>{p.completed ? `${p.score ?? "—"}/${results.total}` : "Still playing…"}</span>
            </div>
          ))}
        </div>
      )}

      <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 10 }}>Breakdown</h3>
      <div className="quiz-breakdown">
        {results.breakdown.map((item, i) => (
          <div key={item.questionId} className={`quiz-breakdown-item${item.correct ? "" : " quiz-breakdown-item--wrong"}`}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginBottom: 4 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ink-soft)" }}>Q{i + 1}</span>
              <i className={`ti ti-${item.correct ? "check" : "x"}`} style={{ color: item.correct ? "var(--green-mid)" : "#c0392b" }} />
            </div>
            <p style={{ fontSize: 13, lineHeight: 1.5, marginBottom: 8 }}>{item.prompt}</p>
            <button type="button" className="ref-chip" onClick={() => onOpenArticle(item.chapter_num, item.article_num)}>
              <i className="ti ti-book-2" style={{ fontSize: 12 }} /> Article {item.article_num}
            </button>
          </div>
        ))}
      </div>

      {onPlayAgain && (
        <button type="button" className="quiz-primary-btn" style={{ marginTop: 16 }} onClick={onPlayAgain}>
          Play again
        </button>
      )}
    </div>
  );
}
