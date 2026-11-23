"use client";
import { useState } from "react";
import type { QuizQuestionPublic } from "@/lib/quiz-types";

type Props = {
  questions: QuizQuestionPublic[];
  sessionId: string;
  playerId: string;
  onComplete: (sessionId: string) => void;
  onOpenArticle: (chap: number, art: number) => void;
  startIndex?: number;
  initialScore?: number;
};

type Feedback = {
  correct: boolean;
  explanation: string;
  correctAnswer: string;
  article_num: number;
  chapter_num: number;
};

export default function QuizRunner({
  questions,
  sessionId,
  playerId,
  onComplete,
  onOpenArticle,
  startIndex = 0,
  initialScore = 0,
}: Props) {
  const [index, setIndex] = useState(startIndex);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [score, setScore] = useState(initialScore);
  const [finished, setFinished] = useState(false);

  const q = questions[index];
  const progress = `${index + 1} / ${questions.length}`;

  async function choose(chosen: string) {
    if (!q || submitting || feedback) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/quiz/sessions/${sessionId}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerId, questionId: q.id, chosen }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit");
      setFeedback(data);
      if (data.correct) setScore((s) => s + 1);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Error submitting answer");
    }
    setSubmitting(false);
  }

  async function next() {
    if (index + 1 >= questions.length) {
      setFinished(true);
      await fetch(`/api/quiz/sessions/${sessionId}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerId }),
      });
      onComplete(sessionId);
      return;
    }
    setFeedback(null);
    setIndex((i) => i + 1);
  }

  if (finished) return null;

  if (!q) return <p>Loading questions…</p>;

  return (
    <div className="quiz-runner">
      <div className="quiz-progress">
        <span>{progress}</span>
        <div className="quiz-progress-bar">
          <div className="quiz-progress-fill" style={{ width: `${((index + (feedback ? 1 : 0)) / questions.length) * 100}%` }} />
        </div>
      </div>

      <div className="quiz-question-card">
        <span className="quiz-format-badge">{q.format === "mcq" ? "Multiple choice" : "True or false"}</span>
        <p className="quiz-prompt">{q.prompt}</p>

        {!feedback && q.format === "mcq" && q.options && (
          <div className="quiz-options">
            {q.options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className="quiz-option-btn"
                disabled={submitting}
                onClick={() => choose(opt.id)}
              >
                <span className="quiz-option-id">{opt.id.toUpperCase()}</span>
                {opt.text}
              </button>
            ))}
          </div>
        )}

        {!feedback && q.format === "tf" && (
          <div className="quiz-tf-row">
            <button type="button" className="quiz-option-btn" disabled={submitting} onClick={() => choose("true")}>
              True
            </button>
            <button type="button" className="quiz-option-btn" disabled={submitting} onClick={() => choose("false")}>
              False
            </button>
          </div>
        )}

        {feedback && (
          <div className={`quiz-feedback ${feedback.correct ? "quiz-feedback--correct" : "quiz-feedback--wrong"}`}>
            <p className="quiz-feedback-title">
              <i className={`ti ti-${feedback.correct ? "check" : "x"}`} />{" "}
              {feedback.correct ? "Correct!" : "Not quite"}
            </p>
            {!feedback.correct && (
              <p style={{ fontSize: 13, marginBottom: 8 }}>
                Correct answer: <strong>{feedback.correctAnswer}</strong>
              </p>
            )}
            <p style={{ fontSize: 13, lineHeight: 1.6, marginBottom: 10 }}>{feedback.explanation}</p>
            <button
              type="button"
              className="ref-chip"
              onClick={() => onOpenArticle(feedback.chapter_num, feedback.article_num)}
            >
              <i className="ti ti-book-2" style={{ fontSize: 12 }} /> Article {feedback.article_num}
            </button>
            <button type="button" className="quiz-next-btn" onClick={next}>
              {index + 1 >= questions.length ? "See results" : "Next question"}
            </button>
          </div>
        )}
      </div>

      <p className="quiz-score-hint">Score so far: {score}</p>
    </div>
  );
}
