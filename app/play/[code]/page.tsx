"use client";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { getPlayerId } from "@/lib/player-id";

export default function JoinByCodePage() {
  const params = useParams();
  const router = useRouter();
  const code = String(params.code || "");
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(true);

  useEffect(() => {
    async function join() {
      if (!/^\d{6}$/.test(code)) {
        setError("Invalid challenge code.");
        setJoining(false);
        return;
      }
      try {
        const res = await fetch("/api/quiz/friend/join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playerId: getPlayerId(), code }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        router.replace(`/play/daily?session=${data.sessionId}&mode=friend`);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not join");
        setJoining(false);
      }
    }
    join();
  }, [code, router]);

  return (
    <main className="katiba-page-wrap">
      <div className="katiba-app play-app" style={{ padding: 24 }}>
        {joining ? (
          <p>Joining challenge {code}…</p>
        ) : (
          <>
            <p className="play-error">{error}</p>
            <Link href="/play" className="quiz-primary-btn" style={{ display: "inline-block", marginTop: 12 }}>
              Back to Play
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
