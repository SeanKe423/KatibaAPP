"use client";
import { useState, useEffect } from "react";

export interface ArticleModalData {
  chapterNum: number;
  articleNum: number;
}

interface Article {
  article_num: number;
  article_title: string;
  content_html: string;
  chapter_num: number;
  chapter_title: string;
  expression_date: string;
  wasAmended: boolean;
}

export default function ArticleModal({
  data,
  onClose,
}: {
  data: ArticleModalData;
  onClose: () => void;
}) {
  const [article, setArticle] = useState<Article | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/constitution/articles/${data.articleNum}`)
      .then((r) => r.json())
      .then((d) => {
        setArticle(d);
        setLoading(false);
      });
  }, [data.articleNum]);

  return (
    <div
      className="modal-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div style={{ padding: "20px 24px 16px", borderBottom: "1px solid var(--border)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 500,
                  color: "var(--green-mid)",
                  textTransform: "uppercase",
                  letterSpacing: "0.8px",
                  marginBottom: 4,
                }}
              >
                Chapter {data.chapterNum} · Article {data.articleNum}
              </div>
              {loading ? (
                <div style={{ height: 20, width: 200, background: "var(--border)", borderRadius: 4 }} />
              ) : (
                <h2
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize: 18,
                    fontWeight: 500,
                    color: "var(--ink)",
                    lineHeight: 1.3,
                  }}
                >
                  {article?.article_title}
                </h2>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                color: "var(--ink-soft)",
                padding: "2px",
                marginLeft: 12,
                flexShrink: 0,
              }}
            >
              <i className="ti ti-x" style={{ fontSize: 20 }} />
            </button>
          </div>
          {article?.wasAmended && (
            <div
              style={{
                marginTop: 8,
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                background: "var(--gold-light)",
                color: "var(--gold)",
                borderRadius: 20,
                padding: "3px 10px",
                fontSize: 12,
                fontWeight: 500,
              }}
            >
              <i className="ti ti-alert-circle" style={{ fontSize: 13 }} /> This article has been amended
            </div>
          )}
        </div>
        <div style={{ padding: "16px 24px 24px" }}>
          {loading ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  style={{
                    height: 14,
                    background: "var(--border)",
                    borderRadius: 4,
                    width: i === 4 ? "60%" : "100%",
                  }}
                />
              ))}
            </div>
          ) : (
            <>
              <div className="article-body" dangerouslySetInnerHTML={{ __html: article?.content_html || "" }} />
              {article?.expression_date && (
                <div
                  style={{
                    marginTop: 16,
                    paddingTop: 12,
                    borderTop: "1px solid var(--border)",
                    fontSize: 12,
                    color: "var(--ink-soft)",
                  }}
                >
                  Constitution of Kenya, 2010 · Version: {article.expression_date}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
