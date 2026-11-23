"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getPlayerId } from "@/lib/player-id";
import type { StreakInfo } from "@/lib/quiz-types";

export default function PlayHub() {
  const router = useRouter();
  const [streak, setStreak] = useState<StreakInfo | null>(null);
  const [code, setCode] = useState("");
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [friendCode, setFriendCode] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const playerId = getPlayerId();
    fetch(`/api/quiz/streak?playerId=${encodeURIComponent(playerId)}`)
      .then((r) => r.json())
      .then(setStreak)
      .catch(() => {});
  }, []);

  async function createFriendChallenge() {
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/quiz/friend/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerId: getPlayerId() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setFriendCode(data.code);
      setShareUrl(data.shareUrl);
      router.push(`/play/daily?session=${data.sessionId}&mode=friend`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create challenge");
    }
    setCreating(false);
  }

  async function joinByCode() {
    if (!code.trim()) return;
    setJoining(true);
    setError(null);
    try {
      const res = await fetch("/api/quiz/friend/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerId: getPlayerId(), code: code.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      router.push(`/play/daily?session=${data.sessionId}&mode=friend`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid code");
    }
    setJoining(false);
  }

  return (
    <div className="play-hub">
      <Link href="/" className="play-back-link">
        <i className="ti ti-arrow-left" /> Back to Katiba
      </Link>

      <h1 className="play-title">Play</h1>
      <p className="play-subtitle">Test your knowledge of the Kenya Constitution 2010</p>

      {streak && (
        <div className="play-streak-card">
          <i className="ti ti-flame" style={{ fontSize: 22, color: "var(--gold)" }} />
          <div>
            <div style={{ fontWeight: 600, fontSize: 15 }}>{streak.playedLast7} of last 7 days</div>
            <div style={{ fontSize: 12, color: "var(--ink-soft)" }}>Keep learning — no harsh streak resets</div>
          </div>
        </div>
      )}

      <div className="play-mode-cards">
        <Link href="/play/daily" className="play-mode-card play-mode-card--primary">
          <i className="ti ti-calendar-event" />
          <div>
            <strong>Daily Challenge</strong>
            <span>10 questions · mix of formats · new set each day</span>
          </div>
          <i className="ti ti-chevron-right play-mode-chevron" />
        </Link>

        <button type="button" className="play-mode-card" onClick={createFriendChallenge} disabled={creating}>
          <i className="ti ti-users" />
          <div>
            <strong>Challenge a Friend</strong>
            <span>10 different questions · share a 6-digit code</span>
          </div>
          <i className="ti ti-chevron-right play-mode-chevron" />
        </button>
      </div>

      {friendCode && shareUrl && (
        <div className="play-share-box">
          <p style={{ fontSize: 13, marginBottom: 8 }}>Share this code with your friend:</p>
          <div className="play-code">{friendCode}</div>
          <p style={{ fontSize: 12, color: "var(--ink-soft)", wordBreak: "break-all" }}>{shareUrl}</p>
        </div>
      )}

      <div className="play-join-box">
        <label htmlFor="join-code" style={{ fontSize: 13, fontWeight: 500 }}>
          Enter friend&apos;s code
        </label>
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <input
            id="join-code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="482910"
            maxLength={6}
            className="play-code-input"
          />
          <button type="button" className="quiz-primary-btn" onClick={joinByCode} disabled={joining || code.length < 6}>
            Join
          </button>
        </div>
      </div>

      {error && <p className="play-error">{error}</p>}
    </div>
  );
}
