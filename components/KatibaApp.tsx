"use client";
import { useState, useRef, useEffect, useMemo } from "react";
import { QUICK_TOPICS } from "@/lib/quick-topics";

// ─── Types ────────────────────────────────────────────────────────────────────
interface Chapter { chapter_num: number; chapter_title: string; article_count: number; }
interface Article { article_num: number; article_title: string; content_html: string; content_text: string; chapter_num?: number; chapter_title?: string; expression_date?: string; wasAmended?: boolean; }
interface DailyFact { fact: string; chap: number; art: number; }
interface FAQ { q: string; a: string; chap: number; art: number; }
interface Message { role: "user" | "ai"; text: string; refs?: Array<{ label: string; chap: number; art: number }>; }
interface ModalData { chapterNum: number; articleNum: number; }

// ─── Article Modal ────────────────────────────────────────────────────────────
function ArticleModal({ data, onClose }: { data: ModalData; onClose: () => void }) {
  const [article, setArticle] = useState<(Article & { chapter_num: number; chapter_title: string; expression_date: string; wasAmended: boolean }) | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/constitution/articles/${data.articleNum}`)
      .then(r => r.json())
      .then(d => { setArticle(d); setLoading(false); });
  }, [data.articleNum]);

  return (
    <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-card">
        <div style={{ padding: "20px 24px 16px", borderBottom: "1px solid var(--border)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 500, color: "var(--green-mid)", textTransform: "uppercase", letterSpacing: "0.8px", marginBottom: 4 }}>
                Chapter {data.chapterNum} · Article {data.articleNum}
              </div>
              {loading ? (
                <div style={{ height: 20, width: 200, background: "var(--border)", borderRadius: 4 }} />
              ) : (
                <h2 style={{ fontFamily: "var(--font-display)", fontSize: 18, fontWeight: 500, color: "var(--ink)", lineHeight: 1.3 }}>
                  {article?.article_title}
                </h2>
              )}
            </div>
            <button type="button" onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--ink-soft)", padding: "2px", marginLeft: 12, flexShrink: 0 }}>
              <i className="ti ti-x" style={{ fontSize: 20 }} />
            </button>
          </div>
          {article?.wasAmended && (
            <div style={{ marginTop: 8, display: "inline-flex", alignItems: "center", gap: 5, background: "var(--gold-light)", color: "var(--gold)", borderRadius: 20, padding: "3px 10px", fontSize: 12, fontWeight: 500 }}>
              <i className="ti ti-alert-circle" style={{ fontSize: 13 }} /> This article has been amended
            </div>
          )}
        </div>
        <div style={{ padding: "16px 24px 24px" }}>
          {loading ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {[1,2,3,4].map(i => <div key={i} style={{ height: 14, background: "var(--border)", borderRadius: 4, width: i === 4 ? "60%" : "100%" }} />)}
            </div>
          ) : (
            <>
              <div className="article-body" dangerouslySetInnerHTML={{ __html: article?.content_html || "" }} />
              {article?.expression_date && (
                <div style={{ marginTop: 16, paddingTop: 12, borderTop: "1px solid var(--border)", fontSize: 12, color: "var(--ink-soft)" }}>
                  Constitution of Kenya, 2010 · Version: {article.expression_date}
                  <a href="https://new.kenyalaw.org/akn/ke/act/2010/constitution/" target="_blank" rel="noopener noreferrer"
                    style={{ marginLeft: 10, color: "var(--green-mid)", textDecoration: "none", fontWeight: 500 }}>
                    View on Kenya Law <i className="ti ti-external-link" style={{ fontSize: 11 }} />
                  </a>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function KatibaApp({ chapters, dailyFact, faqs }: { chapters: Chapter[]; dailyFact: DailyFact; faqs: FAQ[] }) {
  const [tab, setTab] = useState<"home" | "ask" | "faq" | "browse">("home");
  const [modal, setModal] = useState<ModalData | null>(null);
  const [expandedChapters, setExpandedChapters] = useState<Set<number>>(new Set());
  const [chapterArticles, setChapterArticles] = useState<Record<number, Article[]>>({});
  const [loadingChapter, setLoadingChapter] = useState<number | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([
    { role: "ai", text: "Habari! Ask me anything about the Constitution of Kenya 2010. Every answer I give will reference the exact article it comes from, and you can tap any reference to read the full text.\n\nTry: \"What rights do I have if I'm arrested?\"" }
  ]);
  const [input, setInput] = useState("");
  const [asking, setAsking] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Array<{ chapter_num: number; chapter_title: string; article_num: number; article_title: string; excerpt: string }> | null>(null);
  const [searching, setSearching] = useState(false);
  const [expandedTopic, setExpandedTopic] = useState<string | null>(null);
  const [askConfigWarning, setAskConfigWarning] = useState<string | null>(null);
  const topicPanelRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, asking]);

  useEffect(() => {
    fetch("/api/constitution/status")
      .then((r) => r.json())
      .then((d: { ask?: { configured?: boolean; geminiKeyFormatHint?: string }; hint?: string }) => {
        if (d.ask?.configured) {
          setAskConfigWarning(null);
          return;
        }
        const parts = [d.hint, d.ask?.geminiKeyFormatHint].filter(Boolean);
        setAskConfigWarning(parts.join(" ") || "AI is not configured on the server.");
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!expandedTopic) return;
    const id = requestAnimationFrame(() => {
      topicPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return () => cancelAnimationFrame(id);
  }, [expandedTopic]);

  const activeTopic = useMemo(
    () => QUICK_TOPICS.find((t) => t.label === expandedTopic) ?? null,
    [expandedTopic]
  );

  const openArticle = (chap: number, art: number) => setModal({ chapterNum: chap, articleNum: art });

  // Ask AI
  async function sendQuestion(q?: string) {
    const question = q || input.trim();
    if (!question || asking) return;
    setInput("");
    setTab("ask");
    setMessages(prev => [...prev, { role: "user", text: question }]);
    setAsking(true);
    try {
      const res = await fetch("/api/constitution/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
      });
      const data = await res.json();
      if (!res.ok) {
        const errText = [data.error, data.geminiKeyFormatHint].filter(Boolean).join(" ");
        setMessages(prev => [...prev, { role: "ai", text: errText || `Request failed (${res.status}).` }]);
        return;
      }
      setMessages(prev => [...prev, { role: "ai", text: data.answer || "Sorry, something went wrong.", refs: data.refs }]);
    } catch {
      setMessages(prev => [...prev, { role: "ai", text: "Unable to connect. Please try again." }]);
    } finally {
      setAsking(false);
    }
  }

  // Expand/collapse chapter in browse tab
  async function toggleChapter(num: number) {
    if (expandedChapters.has(num)) {
      setExpandedChapters(prev => { const n = new Set(prev); n.delete(num); return n; });
      return;
    }
    if (!chapterArticles[num]) {
      setLoadingChapter(num);
      const res = await fetch(`/api/constitution/chapters/${num}`);
      const data = await res.json();
      setChapterArticles(prev => ({ ...prev, [num]: data }));
      setLoadingChapter(null);
    }
    setExpandedChapters(prev => new Set([...prev, num]));
  }

  // Search
  useEffect(() => {
    if (!searchQuery.trim()) { setSearchResults(null); return; }
    const t = setTimeout(async () => {
      setSearching(true);
      const res = await fetch(`/api/constitution/search?q=${encodeURIComponent(searchQuery)}`);
      const data = await res.json();
      setSearchResults(data.results || []);
      setSearching(false);
    }, 350);
    return () => clearTimeout(t);
  }, [searchQuery]);

  // ── Render ───────────────────────────────────────────────────────────────────
  return (
    <>
      {modal && <ArticleModal data={modal} onClose={() => setModal(null)} />}

      <div className="katiba-app">

        {/* Header */}
        <div className="katiba-header">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontSize: 22 }}>🇰🇪</span>
            <div>
              <div style={{ fontFamily: "var(--font-display)", fontSize: 18, fontWeight: 600, color: "white", letterSpacing: "-0.3px" }}>Katiba App</div>
              <div style={{ fontSize: 11, color: "rgba(255,255,255,0.6)", marginTop: -1 }}>Kenya Constitution 2010</div>
            </div>
          </div>
        </div>

        {/* Tab bar */}
        <div className="katiba-tabs">
          {(["home","ask","faq","browse"] as const).map(t => (
            <button key={t} type="button" onClick={() => setTab(t)}
              style={{ flex: 1, padding: "10px 4px", border: "none", borderBottom: tab === t ? "2px solid var(--green-mid)" : "2px solid transparent",
                background: "none", cursor: "pointer", fontSize: 12, fontWeight: 500,
                color: tab === t ? "var(--green-mid)" : "var(--ink-soft)", fontFamily: "var(--font-body)",
                textTransform: "capitalize", transition: "color 0.15s", display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
              <i className={`ti ti-${t === "home" ? "home" : t === "ask" ? "message-circle" : t === "faq" ? "help-circle" : "book-2"}`} style={{ fontSize: 18 }} />
              {t}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className={`katiba-main${tab === "ask" || tab === "home" ? " katiba-main--with-input" : ""}`}>

          {/* ── HOME ── */}
          {tab === "home" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {/* Daily fact card */}
              <div style={{ background: "linear-gradient(135deg, var(--green-deep) 0%, var(--green-mid) 100%)", borderRadius: var_("--radius-lg"), padding: "18px 20px", color: "white" }}>
                <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "1.2px", opacity: 0.7, marginBottom: 8, display: "flex", alignItems: "center", gap: 5 }}>
                  <i className="ti ti-calendar" style={{ fontSize: 13 }} /> Daily constitutional fact
                </div>
                <p style={{ fontSize: 15, lineHeight: 1.65, marginBottom: 12 }}>{dailyFact.fact}</p>
                <button type="button" className="ref-chip" onClick={() => openArticle(dailyFact.chap, dailyFact.art)}
                  style={{ background: "rgba(255,255,255,0.18)", color: "white", borderColor: "rgba(255,255,255,0.25)" }}>
                  <i className="ti ti-book-2" style={{ fontSize: 13 }} />
                  Article {dailyFact.art} — Read in full
                </button>
              </div>

              {/* Quick topics — tap tile to expand; Article / Ask AI inside expanded panel */}
              <div>
                <div style={{ fontSize: 11, fontWeight: 500, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: "0.8px", marginBottom: 10 }}>Quick topics</div>
                <div className="katiba-quick-topics">
                  {QUICK_TOPICS.map((topic) => {
                    const isOpen = expandedTopic === topic.label;
                    return (
                      <button
                        key={topic.label}
                        type="button"
                        aria-expanded={isOpen}
                        className={`katiba-topic-tile${isOpen ? " katiba-topic-tile--open" : ""}`}
                        onClick={() => setExpandedTopic(isOpen ? null : topic.label)}
                      >
                        <i className={`ti ti-${topic.icon}`} aria-hidden />
                        <span>{topic.label}</span>
                        <i className={`ti ti-chevron-${isOpen ? "up" : "down"} katiba-topic-tile-chevron`} aria-hidden />
                      </button>
                    );
                  })}
                  {activeTopic && (
                    <div ref={topicPanelRef} className="katiba-topic-expanded" role="region" aria-label={activeTopic.label}>
                      <div className="katiba-topic-expanded-header">
                        <h3>{activeTopic.label}</h3>
                        <button
                          type="button"
                          className="katiba-topic-close"
                          aria-label="Close topic"
                          onClick={() => setExpandedTopic(null)}
                        >
                          <i className="ti ti-x" aria-hidden />
                        </button>
                      </div>
                      <p className="katiba-topic-card-summary">{activeTopic.summary}</p>
                      <div className="katiba-topic-card-actions">
                        <button type="button" className="ref-chip" onClick={() => openArticle(activeTopic.chap, activeTopic.art)}>
                          <i className="ti ti-book-2" style={{ fontSize: 12 }} aria-hidden />
                          Article {activeTopic.art}
                        </button>
                        <button
                          type="button"
                          className="topic-ask-ai"
                          disabled={asking}
                          onClick={() => sendQuestion(activeTopic.askPrompt)}
                        >
                          <i className="ti ti-sparkles" style={{ fontSize: 14 }} aria-hidden />
                          Ask AI
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* About banner */}
              <div style={{ background: "var(--gold-light)", border: "1px solid #f0d89a", borderRadius: var_("--radius-md"), padding: "12px 14px" }}>
                <div style={{ fontSize: 13, fontWeight: 500, color: "var(--gold)", marginBottom: 3 }}>
                  <i className="ti ti-info-circle" style={{ fontSize: 14, marginRight: 5 }} />Know your constitution
                </div>
                <p style={{ fontSize: 12, color: "#7a6020", lineHeight: 1.5 }}>
                  Tap a topic to open a short summary, then Article for the full text or Ask AI for a conversational answer.
                </p>
              </div>
            </div>
          )}

          {/* ── ASK ── */}
          {tab === "ask" && (
            <div className="katiba-chat-messages">
              {askConfigWarning && (
                <div
                  role="alert"
                  style={{
                    background: "var(--gold-light)",
                    border: "1px solid #f0d89a",
                    borderRadius: "var(--radius-md)",
                    padding: "10px 12px",
                    fontSize: 12,
                    lineHeight: 1.5,
                    color: "#7a6020",
                  }}
                >
                  <i className="ti ti-alert-triangle" style={{ marginRight: 6 }} />
                  {askConfigWarning}
                </div>
              )}
              {messages.map((msg, i) => (
                <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: msg.role === "user" ? "flex-end" : "flex-start", gap: 4 }}>
                  <div className={`katiba-bubble ${msg.role === "user" ? "bubble-user" : "bubble-ai"}`}
                    style={{ padding: "10px 14px", fontSize: 14, lineHeight: 1.65, whiteSpace: "pre-wrap" }}>
                    {msg.text}
                  </div>
                  {msg.refs && msg.refs.length > 0 && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 5, maxWidth: "85%", paddingLeft: 2 }}>
                      {msg.refs.map((r, ri) => (
                        <button type="button" key={ri} className="ref-chip" onClick={() => openArticle(r.chap, r.art)}>
                          <i className="ti ti-book-2" style={{ fontSize: 12 }} /> {r.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {asking && (
                <div className="bubble-ai" style={{ alignSelf: "flex-start", padding: "12px 16px", display: "flex", gap: 5 }}>
                  <span className="typing-dot" /><span className="typing-dot" /><span className="typing-dot" />
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}

          {/* ── FAQ ── */}
          {tab === "faq" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 500, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: "0.8px", marginBottom: 4 }}>
                Frequently asked questions
              </div>
              {faqs.map((faq, i) => (
                <div key={i} style={{ background: "white", border: "1px solid var(--border)", borderRadius: var_("--radius-md"), overflow: "hidden", boxShadow: "var(--shadow-sm)" }}>
                  <button type="button" onClick={() => setOpenFaq(openFaq === i ? null : i)}
                    style={{ width: "100%", padding: "12px 14px", background: "none", border: "none", cursor: "pointer",
                      textAlign: "left", display: "flex", justifyContent: "space-between", alignItems: "center",
                      fontFamily: "var(--font-body)", fontSize: 14, fontWeight: 500, color: "var(--ink)" }}>
                    {faq.q}
                    <i className={`ti ti-chevron-${openFaq === i ? "up" : "down"}`} style={{ fontSize: 16, color: "var(--ink-soft)", flexShrink: 0, marginLeft: 8 }} />
                  </button>
                  {openFaq === i && (
                    <div style={{ padding: "0 14px 14px", borderTop: "1px solid var(--border)", background: "var(--green-pale)" }}>
                      <p style={{ fontSize: 13, color: "var(--ink-mid)", lineHeight: 1.65, paddingTop: 12, marginBottom: 10 }}>{faq.a}</p>
                      <button type="button" className="ref-chip" onClick={() => openArticle(faq.chap, faq.art)}>
                        <i className="ti ti-book-2" style={{ fontSize: 12 }} /> Article {faq.art}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* ── BROWSE ── */}
          {tab === "browse" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {/* Search */}
              <div style={{ position: "relative" }}>
                <i className="ti ti-search" style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--ink-soft)", fontSize: 16 }} />
                <input value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search chapters and articles..."
                  style={{ width: "100%", padding: "10px 14px 10px 38px", border: "1px solid var(--border)",
                    borderRadius: var_("--radius-md"), fontFamily: "var(--font-body)", fontSize: 14,
                    background: "white", color: "var(--ink)", outline: "none", boxShadow: "var(--shadow-sm)" }}
                  onFocus={e => (e.target.style.borderColor = "var(--green-mid)")}
                  onBlur={e => (e.target.style.borderColor = "var(--border)")}
                />
              </div>

              {/* Search results */}
              {searchQuery && (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {searching ? (
                    <div style={{ textAlign: "center", padding: 20, color: "var(--ink-soft)", fontSize: 13 }}>Searching…</div>
                  ) : searchResults && searchResults.length === 0 ? (
                    <div style={{ textAlign: "center", padding: 20, color: "var(--ink-soft)", fontSize: 13 }}>No results for &quot;{searchQuery}&quot;</div>
                  ) : searchResults?.map((r, i) => (
                    <button key={i} onClick={() => openArticle(r.chapter_num, r.article_num)}
                      style={{ background: "white", border: "1px solid var(--border)", borderRadius: var_("--radius-md"),
                        padding: "12px 14px", textAlign: "left", cursor: "pointer", fontFamily: "var(--font-body)", boxShadow: "var(--shadow-sm)" }}>
                      <div style={{ fontSize: 10, color: "var(--green-mid)", fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.6px", marginBottom: 3 }}>
                        Ch.{r.chapter_num} · Article {r.article_num}
                      </div>
                      <div style={{ fontSize: 14, fontWeight: 500, color: "var(--ink)", marginBottom: 4 }}>{r.article_title}</div>
                      <div style={{ fontSize: 12, color: "var(--ink-soft)", lineHeight: 1.5 }}>{r.excerpt}</div>
                    </button>
                  ))}
                </div>
              )}

              {/* Chapter list */}
              {!searchQuery && (
                <div className="katiba-chapter-list">
                  {chapters.map(ch => (
                    <div key={ch.chapter_num} style={{ background: "white", border: "1px solid var(--border)", borderRadius: var_("--radius-md"), overflow: "hidden", boxShadow: "var(--shadow-sm)" }}>
                      <button onClick={() => toggleChapter(ch.chapter_num)}
                        style={{ width: "100%", padding: "12px 14px", background: "none", border: "none", cursor: "pointer",
                          textAlign: "left", display: "flex", alignItems: "center", gap: 10, fontFamily: "var(--font-body)" }}>
                        <span style={{ fontSize: 11, fontWeight: 500, color: "white", background: "var(--green-mid)", padding: "2px 8px", borderRadius: 12, whiteSpace: "nowrap", flexShrink: 0 }}>
                          Ch. {ch.chapter_num}
                        </span>
                        <span style={{ fontSize: 13, fontWeight: 500, color: "var(--ink)", flex: 1, textAlign: "left" }}>{ch.chapter_title}</span>
                        <span style={{ fontSize: 12, color: "var(--ink-soft)", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 4 }}>
                          {ch.article_count} arts
                          {loadingChapter === ch.chapter_num ? (
                            <i className="ti ti-loader-2" style={{ fontSize: 14, animation: "spin 1s linear infinite" }} />
                          ) : (
                            <i className={`ti ti-chevron-${expandedChapters.has(ch.chapter_num) ? "up" : "down"}`} style={{ fontSize: 14 }} />
                          )}
                        </span>
                      </button>
                      {expandedChapters.has(ch.chapter_num) && chapterArticles[ch.chapter_num] && (
                        <div style={{ borderTop: "1px solid var(--border)", background: "var(--surface)" }}>
                          {chapterArticles[ch.chapter_num].map(art => (
                            <button key={art.article_num} onClick={() => openArticle(ch.chapter_num, art.article_num)}
                              style={{ width: "100%", padding: "9px 14px 9px 28px", background: "none", border: "none",
                                borderBottom: "1px solid var(--border)", cursor: "pointer", textAlign: "left",
                                fontFamily: "var(--font-body)", display: "flex", alignItems: "center", gap: 10 }}>
                              <span style={{ fontSize: 11, color: "var(--green-mid)", fontWeight: 500, minWidth: 56 }}>Art. {art.article_num}</span>
                              <span style={{ fontSize: 13, color: "var(--ink)" }}>{art.article_title}</span>
                              <i className="ti ti-chevron-right" style={{ fontSize: 13, color: "var(--ink-soft)", marginLeft: "auto" }} />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Ask input bar (visible on ask tab and home) */}
        {(tab === "ask" || tab === "home") && (
          <div className="katiba-input-bar">
            <div style={{ display: "flex", gap: 8, maxWidth: 820, margin: "0 auto", width: "100%" }}>
              <input value={input} onChange={e => setInput(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendQuestion(); } }}
                placeholder="Ask about the constitution…"
                style={{ flex: 1, padding: "9px 14px", border: "1px solid var(--border)", borderRadius: 24,
                  fontFamily: "var(--font-body)", fontSize: 14, background: "var(--surface)", color: "var(--ink)", outline: "none" }}
                onFocus={e => (e.target.style.borderColor = "var(--green-mid)")}
                onBlur={e => (e.target.style.borderColor = "var(--border)")}
              />
              <button type="button" onClick={() => sendQuestion()} disabled={asking || !input.trim()}
                style={{ width: 40, height: 40, borderRadius: "50%", background: asking || !input.trim() ? "var(--border)" : "var(--green-mid)",
                  border: "none", cursor: asking || !input.trim() ? "not-allowed" : "pointer",
                  display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, transition: "background 0.15s" }}>
                <i className="ti ti-send" style={{ fontSize: 16, color: "white" }} />
              </button>
            </div>
          </div>
        )}

      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </>
  );
}

// Helper to use CSS variables in inline styles
function var_(v: string) { return `var(${v})`; }
