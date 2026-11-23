"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import ArticleModal, { type ArticleModalData } from "@/components/ArticleModal";
import QuizResults from "@/components/play/QuizResults";
import { getPlayerId } from "@/lib/player-id";
import type { QuizSessionResults } from "@/lib/quiz-types";

export default function ResultsPage() {
  const params = useParams();
  const sessionId = String(params.sessionId || "");
  const [results, setResults] = useState<QuizSessionResults | null>(null);
  const [modal, setModal] = useState<ArticleModalData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const playerId = getPlayerId();

  useEffect(() => {
    fetch(`/api/quiz/sessions/${sessionId}/results?playerId=${encodeURIComponent(playerId)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.error) setError(data.error);
        else setResults(data);
      });
  }, [sessionId, playerId]);

  return (
    <main className="katiba-page-wrap">
      <div className="katiba-app play-app" style={{ padding: 16 }}>
        {modal && <ArticleModal data={modal} onClose={() => setModal(null)} />}
        <Link href="/play" className="play-back-link">
          <i className="ti ti-arrow-left" /> Play
        </Link>
        {error && <p className="play-error">{error}</p>}
        {results && (
          <QuizResults
            results={results}
            playerId={playerId}
            onOpenArticle={(chap, art) => setModal({ chapterNum: chap, articleNum: art })}
            onPlayAgain={() => (window.location.href = "/play")}
          />
        )}
      </div>
    </main>
  );
}
