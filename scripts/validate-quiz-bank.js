#!/usr/bin/env node
/**
 * Validate quiz bank JSON and write approved-only output.
 * Usage: node scripts/validate-quiz-bank.js [input.json]
 */
const fs = require("fs");
const path = require("path");

const inputPath =
  process.argv[2] || path.join(__dirname, "..", "lib", "quiz-bank.json");
const outputPath = path.join(__dirname, "..", "lib", "quiz-bank.json");

const raw = JSON.parse(fs.readFileSync(inputPath, "utf8"));
const ambiguous = /\b(unless|subject to|except when|may be limited)\b/i;

let approved = 0;
let rejected = 0;
const out = [];

for (const q of raw) {
  const issues = [];
  if (!q.prompt || !q.correct_answer || !q.explanation) {
    issues.push("missing required fields");
  }
  if (q.format === "mcq") {
    if (!Array.isArray(q.options) || q.options.length < 2) {
      issues.push("mcq needs options");
    } else if (!q.options.some((o) => o.id === q.correct_answer)) {
      issues.push("correct_answer not in options");
    }
  }
  if (q.format === "tf") {
    const c = String(q.correct_answer).toLowerCase();
    if (c !== "true" && c !== "false") issues.push("tf answer must be true/false");
    if (ambiguous.test(q.prompt)) issues.push("ambiguous tf stem");
  }
  if (issues.length) {
    rejected++;
    continue;
  }
  out.push({ ...q, status: q.status === "rejected" ? "rejected" : "approved" });
  if (out[out.length - 1].status === "approved") approved++;
}

fs.writeFileSync(outputPath, JSON.stringify(out.filter((q) => q.status === "approved"), null, 2));
console.log(`Approved: ${approved}, Rejected: ${rejected}, Wrote ${outputPath}`);
