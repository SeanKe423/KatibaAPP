#!/usr/bin/env node
/**
 * Seed quiz_questions from lib/quiz-bank.json into Postgres.
 * Usage: node scripts/seed-quiz-bank.js
 */
require("dotenv").config({ path: ".env.local" });
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { Pool } = require("pg");

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const bankPath = path.join(__dirname, "..", "lib", "quiz-bank.json");

function promptHash(prompt) {
  return crypto.createHash("sha256").update(prompt).digest("hex").slice(0, 16);
}

async function seed() {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL not set in .env.local");
    process.exit(1);
  }
  const questions = JSON.parse(fs.readFileSync(bankPath, "utf8"));
  let inserted = 0;
  let skipped = 0;

  for (const q of questions) {
    if (q.status !== "approved") continue;
    const ph = promptHash(q.prompt);
    const existing = await pool.query(
      `SELECT id FROM quiz_questions WHERE prompt_hash = $1 AND article_num = $2`,
      [ph, q.article_num]
    );
    if (existing.rows.length > 0) {
      skipped++;
      continue;
    }
    await pool.query(
      `INSERT INTO quiz_questions
       (format, prompt, options, correct_answer, explanation, article_num, chapter_num, article_hash, difficulty, status, prompt_hash)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        q.format,
        q.prompt,
        q.options ?? null,
        q.correct_answer,
        q.explanation,
        q.article_num,
        q.chapter_num,
        q.article_hash || "",
        q.difficulty ?? 2,
        "approved",
        ph,
      ]
    );
    inserted++;
  }

  console.log(`Seeded ${inserted} questions (${skipped} skipped as duplicates).`);
  await pool.end();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
