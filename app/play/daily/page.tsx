"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import ArticleModal, { type ArticleModalData } from "@/components/ArticleModal";
import QuizRunner from "@/components/play/QuizRunner";
import QuizResults from "@/components/play/QuizResults";
import {
  clearDailySessionCache,
  getDailySessionCache,
  getPlayerId,
  setDailySessionCache,
} from "@/lib/player-id";
import type { QuizQuestionPublic, QuizSessionResults } from "@/lib/quiz-types";
import { todayNairobi } from "@/lib/quiz-utils";

function DailyPlayContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const resumeSessionId = searchParams.get("session");
  const mode = searchParams.get("mode") || "daily";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<QuizQuestionPublic[]>([]);
  const [startIndex, setStartIndex] = useState(0);
  const [initialScore, setInitialScore] = useState(0);
  const [results, setResults] = useState<QuizSessionResults | null>(null);
  const [modal, setModal] = useState<ArticleModalData | null>(null);
  const [friendCode, setFriendCode] = useState<string | null>(null);

  const playerId = getPlayerId();

  const loadResults = useCallback(
    async (sid: string) => {
      const res = await fetch(
        `/api/quiz/sessions/${sid}/results?playerId=${encodeURIComponent(playerId)}`
      );
      const data = await res.json();
      if (res.ok) setResults(data);
    },
    [playerId]
  );

  useEffect(() => {
    let cancelled = false;

    async function startFreshDaily() {
      const today = todayNairobi();
      const res = await fetch("/api/quiz/daily/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (cancelled) return;
      setSessionId(data.sessionId);
      setQuestions(data.questions);
      setDailySessionCache(today, data.sessionId);
    }

    async function init() {
      setLoading(true);
      setError(null);
      try {
        if (resumeSessionId) {
          const stateRes = await fetch(
            `/api/quiz/sessions/${resumeSessionId}?playerId=${encodeURIComponent(playerId)}`
          );
          if (stateRes.ok) {
            const state = await stateRes.json();
            if (cancelled) return;
            if (state.completed) {
              setSessionId(resumeSessionId);
              await loadResults(resumeSessionId);
              setLoading(false);
              return;
            }
            setSessionId(resumeSessionId);
            setQuestions(state.allQuestions);
            setStartIndex(state.answeredCount ?? 0);
            setInitialScore(state.correctCount ?? 0);
            if (state.challengeCode) setFriendCode(state.challengeCode);
            if (mode === "daily") setDailySessionCache(todayNairobi(), resumeSessionId);
            setLoading(false);
            return;
          }
          if (mode === "daily") {
            clearDailySessionCache();
          } else {
            const state = await stateRes.json();
            throw new Error(state.error || "Session not found.");
          }
        }

        const cache = getDailySessionCache();
        const today = todayNairobi();
        if (cache?.date === today && cache.sessionId) {
          const stateRes = await fetch(
            `/api/quiz/sessions/${cache.sessionId}?playerId=${encodeURIComponent(playerId)}`
          );
          if (stateRes.ok) {
            const state = await stateRes.json();
            if (cancelled) return;
            if (!state.completed && (state.remaining?.length > 0 || state.answeredCount < state.allQuestions?.length)) {
              setSessionId(cache.sessionId);
              setQuestions(state.allQuestions);
              setStartIndex(state.answeredCount ?? 0);
              setInitialScore(state.correctCount ?? 0);
              setLoading(false);
              return;
            }
            if (state.completed) {
              setSessionId(cache.sessionId);
              await loadResults(cache.sessionId);
              setLoading(false);
              return;
            }
          } else {
            clearDailySessionCache();
          }
        }

        await startFreshDaily();
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to start");
        }
      }
      if (!cancelled) setLoading(false);
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [resumeSessionId, playerId, loadResults, mode]);

  function handleComplete(sid: string) {
    loadResults(sid);
  }

  if (loading) {
    return (
      <div className="play-loading">
        <span className="typing-dot" />
        <span className="typing-dot" />
        <span className="typing-dot" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="play-error-page">
        <p>{error}</p>
        <Link href="/play" className="quiz-primary-btn" style={{ display: "inline-block", marginTop: 12 }}>
          Back to Play
        </Link>
      </div>
    );
  }

  return (
    <>
      {modal && <ArticleModal data={modal} onClose={() => setModal(null)} />}
      <div className="play-daily">
        <Link href="/play" className="play-back-link">
          <i className="ti ti-arrow-left" /> Play
        </Link>
        <h1 className="play-title" style={{ fontSize: 20 }}>
          {mode === "friend" ? "Friend Challenge" : "Daily Challenge"}
        </h1>
        {friendCode && (
          <div className="play-share-box">
            <p style={{ fontSize: 13 }}>Share code: <strong>{friendCode}</strong></p>
          </div>
        )}

        {results ? (
          <QuizResults
            results={results}
            playerId={playerId}
            onOpenArticle={(chap, art) => setModal({ chapterNum: chap, articleNum: art })}
            onPlayAgain={() => router.push("/play")}
          />
        ) : sessionId && questions.length > 0 && startIndex < questions.length ? (
          <QuizRunner
            sessionId={sessionId}
            playerId={playerId}
            questions={questions}
            startIndex={startIndex}
            initialScore={initialScore}
            onComplete={handleComplete}
            onOpenArticle={(chap, art) => setModal({ chapterNum: chap, articleNum: art })}
          />
        ) : sessionId && startIndex >= questions.length && !results ? (
          <p>Loading results…</p>
        ) : (
          <p>All questions answered.</p>
        )}
      </div>
    </>
  );
}

export default function DailyPlayPage() {
  return (
    <main className="katiba-page-wrap">
      <div className="katiba-app play-app">
        <Suspense fallback={<div className="play-loading">Loading…</div>}>
          <DailyPlayContent />
        </Suspense>
      </div>
    </main>
  );
}
