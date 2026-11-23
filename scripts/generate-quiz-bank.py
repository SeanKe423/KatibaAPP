#!/usr/bin/env python3
"""
Generate draft quiz questions from constitution articles using Gemini.
Requires GEMINI_API_KEY in .env.local. Run offline — not used at gameplay time.

Usage:
  python scripts/generate-quiz-bank.py
  python scripts/validate-quiz-bank.js
  node scripts/seed-quiz-bank.js
"""
from __future__ import annotations

import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_TS = ROOT / "lib" / "constitution-data.ts"
OUT_DIR = ROOT / "scripts" / "output"
OUT_RAW = OUT_DIR / "quiz-bank.raw.json"

# Load .env.local
env_path = ROOT / ".env.local"
if env_path.exists():
    for line in env_path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, _, v = line.partition("=")
            os.environ.setdefault(k.strip(), v.strip())

GEMINI_KEY = os.environ.get("GEMINI_API_KEY", "")
MODEL = os.environ.get("GEMINI_MODEL", "gemini-2.0-flash-lite")


def parse_articles_from_ts() -> list[dict]:
    text = DATA_TS.read_text(encoding="utf-8")
    articles = []
    # Simple parse: "num": N, "title": "...", within chapters
    chapter_num = 0
    for ch_match in re.finditer(r'"num":\s*(\d+),\s*\n\s*"title":\s*"([^"]+)"', text):
        # Heuristic: chapter headers appear before "articles": [
        pass
    # Parse article blocks
    art_pattern = re.compile(
        r'\{\s*"num":\s*(\d+),\s*"title":\s*"([^"]+)",\s*"text":\s*"((?:[^"\\]|\\.)*)"\s*\}',
        re.DOTALL,
    )
    # Find chapter context by scanning backwards from each article
    for m in art_pattern.finditer(text):
        art_num = int(m.group(1))
        title = m.group(2)
        body = m.group(3).replace("\\n", " ")[:1200]
        # Default chapter 4 for Bill of Rights range
        chap = 4 if 19 <= art_num <= 59 else (11 if art_num >= 176 else 1)
        articles.append(
            {
                "article_num": art_num,
                "chapter_num": chap,
                "article_title": title,
                "text": body,
            }
        )
    return articles[:50]  # MVP batch size when API available


def call_gemini(prompt: str) -> str:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent?key={GEMINI_KEY}"
    body = json.dumps({"contents": [{"parts": [{"text": prompt}]}]}).encode()
    req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        data = json.load(resp)
    return data["candidates"][0]["content"]["parts"][0]["text"]


def main() -> None:
    if not GEMINI_KEY:
        print("GEMINI_API_KEY not set. Use: node scripts/bootstrap-quiz-bank.js instead.")
        sys.exit(0)

    articles = parse_articles_from_ts()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    all_q: list[dict] = []

    for art in articles[:10]:
        prompt = f"""From this Kenya Constitution 2010 article ONLY, generate 2 MCQ and 1 true/false question.
Reply with ONLY a JSON array (no markdown):
[{{"format":"mcq","prompt":"...","options":[{{"id":"a","text":"..."}},{{"id":"b","text":"..."}},{{"id":"c","text":"..."}},{{"id":"d","text":"..."}}],"correct_answer":"a","explanation":"..."}},{{"format":"tf","prompt":"...","correct_answer":"true","explanation":"..."}}]

Article {art['article_num']}: {art['article_title']}
{art['text'][:800]}"""
        try:
            raw = call_gemini(prompt)
            match = re.search(r"\[[\s\S]*\]", raw)
            if not match:
                continue
            batch = json.loads(match.group())
            for q in batch:
                q["article_num"] = art["article_num"]
                q["chapter_num"] = art["chapter_num"]
                q["status"] = "draft"
                all_q.append(q)
            print(f"Article {art['article_num']}: {len(batch)} questions")
            time.sleep(2)
        except (urllib.error.HTTPError, json.JSONDecodeError, KeyError) as e:
            print(f"Skip article {art['article_num']}: {e}")

    OUT_RAW.write_text(json.dumps(all_q, indent=2), encoding="utf-8")
    print(f"Wrote {len(all_q)} draft questions to {OUT_RAW}")


if __name__ == "__main__":
    main()
