import { randomUUID } from "crypto";
import quizBankJson from "./quiz-bank.json";
import { pickDailyQuestionIds, DAILY_SIZE } from "./quiz-daily-picker";
import type {
  QuizAnswerResult,
  QuizQuestionPublic,
  QuizQuestionRecord,
  QuizSessionMode,
  QuizSessionResults,
  StreakInfo,
} from "./quiz-types";
import {
  generateFriendCode,
  gradeAnswer,
  hashPrompt,
  last7DatesNairobi,
  todayNairobi,
  presentQuestion,
  toPublicQuestion,
} from "./quiz-utils";

let pool: import("pg").Pool | null = null;

async function getPool() {
  if (!process.env.DATABASE_URL) return null;
  if (!pool) {
    const { default: p } = await import("./db");
    pool = p;
  }
  return pool;
}

async function dbAvailable(): Promise<boolean> {
  const p = await getPool();
  if (!p) return false;
  try {
    await p.query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}

/** Quiz sessions/answers use Postgres only when approved questions are seeded in DB. */
let quizDbReady: boolean | null = null;

async function useQuizDb(): Promise<boolean> {
  if (!(await dbAvailable())) return false;
  if (quizDbReady !== null) return quizDbReady;
  try {
    const p = await getPool();
    const { rows } = await p!.query(
      `SELECT 1 FROM quiz_questions WHERE status = 'approved' LIMIT 1`
    );
    quizDbReady = rows.length > 0;
  } catch {
    quizDbReady = false;
  }
  return quizDbReady;
}

function ensureMemSession(session: MemSession): MemSession {
  let mem = memSessions.get(session.id);
  if (!mem) {
    mem = {
      ...session,
      players: new Map(session.players),
      answers: new Map(),
    };
    for (const pid of session.players.keys()) {
      mem.answers.set(pid, new Map());
    }
    memSessions.set(session.id, mem);
  }
  return mem;
}

async function findActiveDailySession(playerId: string, date: string): Promise<string | null> {
  if (await useQuizDb()) {
    try {
      const p = await getPool();
      const { rows } = await p!.query(
        `SELECT s.id FROM quiz_sessions s
         JOIN quiz_session_players sp ON sp.session_id = s.id
         WHERE s.mode = 'daily' AND s.challenge_date = $1::date AND sp.player_id = $2
           AND s.status = 'active' AND sp.completed_at IS NULL
         ORDER BY s.created_at DESC LIMIT 1`,
        [date, playerId]
      );
      if (rows[0]) return rows[0].id as string;
    } catch {
      /* fall through */
    }
  }
  for (const [id, s] of memSessions) {
    if (
      s.mode === "daily" &&
      s.challenge_date === date &&
      s.status === "active" &&
      s.players.get(playerId) &&
      !s.players.get(playerId)!.completed_at
    ) {
      return id;
    }
  }
  return null;
}

// ─── JSON fallback bank ───────────────────────────────────────────────────────

const jsonBank: QuizQuestionRecord[] = quizBankJson as QuizQuestionRecord[];

function getApprovedFromJson(): QuizQuestionRecord[] {
  return jsonBank.filter((q) => q.status === "approved");
}

async function loadQuestionById(id: number): Promise<QuizQuestionRecord | null> {
  if (await dbAvailable()) {
    try {
      const p = await getPool();
      const { rows } = await p!.query(
        `SELECT id, format, prompt, options, correct_answer, explanation,
                article_num, chapter_num, article_hash, difficulty, status
         FROM quiz_questions WHERE id = $1 AND status = 'approved'`,
        [id]
      );
      if (rows[0]) return mapRow(rows[0]);
    } catch {
      /* fall through */
    }
  }
  return jsonBank.find((q) => q.id === id && q.status === "approved") ?? null;
}

async function loadQuestionsByIds(ids: number[]): Promise<QuizQuestionRecord[]> {
  const results: QuizQuestionRecord[] = [];
  for (const id of ids) {
    const q = await loadQuestionById(id);
    if (q) results.push(q);
  }
  return results;
}

function mapRow(row: Record<string, unknown>): QuizQuestionRecord {
  let options = row.options as QuizQuestionRecord["options"];
  if (typeof options === "string") {
    try {
      options = JSON.parse(options);
    } catch {
      options = null;
    }
  }
  return {
    id: row.id as number,
    format: row.format as QuizQuestionRecord["format"],
    prompt: row.prompt as string,
    options,
    correct_answer: row.correct_answer as string,
    explanation: row.explanation as string,
    article_num: row.article_num as number,
    chapter_num: row.chapter_num as number,
    article_hash: (row.article_hash as string) || "",
    difficulty: (row.difficulty as number) || 2,
    status: row.status as QuizQuestionRecord["status"],
  };
}

// ─── In-memory fallback (no DB) ───────────────────────────────────────────────

type MemPlayer = { started_at: string; score: number | null; completed_at: string | null };
type MemAnswer = { chosen: string; is_correct: boolean };
type MemSession = {
  id: string;
  mode: QuizSessionMode;
  challenge_code: string | null;
  challenge_date: string | null;
  question_ids: number[];
  host_player_id: string | null;
  status: "active" | "completed" | "expired";
  expires_at: string | null;
  players: Map<string, MemPlayer>;
  answers: Map<string, Map<number, MemAnswer>>;
};

declare global {
  // eslint-disable-next-line no-var
  var _quizMemSessions: Map<string, MemSession> | undefined;
  // eslint-disable-next-line no-var
  var _quizMemDaily: Map<string, number[]> | undefined;
  // eslint-disable-next-line no-var
  var _quizMemPlayLog: Map<string, Set<string>> | undefined;
}

const memSessions = globalThis._quizMemSessions ?? new Map<string, MemSession>();
const memDailyChallenges = globalThis._quizMemDaily ?? new Map<string, number[]>();
const memPlayers = new Set<string>();
const memPlayLog = globalThis._quizMemPlayLog ?? new Map<string, Set<string>>();

if (process.env.NODE_ENV !== "production") {
  globalThis._quizMemSessions = memSessions;
  globalThis._quizMemDaily = memDailyChallenges;
  globalThis._quizMemPlayLog = memPlayLog;
}

function memEnsurePlayer(playerId: string) {
  memPlayers.add(playerId);
}

// ─── Daily challenge ──────────────────────────────────────────────────────────

async function getRecentQuestionIds(): Promise<number[]> {
  if (await useQuizDb()) {
    try {
      const p = await getPool();
      const { rows } = await p!.query(
        `SELECT question_ids FROM daily_challenges
         WHERE challenge_date >= CURRENT_DATE - INTERVAL '7 days'
         ORDER BY challenge_date DESC`
      );
      return rows.flatMap((r: { question_ids: number[] }) => r.question_ids);
    } catch {
      /* fall through */
    }
  }
  return [];
}

export async function ensureDailyChallenge(date: string = todayNairobi()): Promise<number[]> {
  if (await useQuizDb()) {
    try {
      const p = await getPool();
      const existing = await p!.query(
        `SELECT question_ids FROM daily_challenges WHERE challenge_date = $1`,
        [date]
      );
      if (existing.rows[0]) return existing.rows[0].question_ids;

      const approved = await getApprovedQuestions();
      const recent = await getRecentQuestionIds();
      const ids = pickDailyQuestionIds(approved, date, recent);
      if (ids.length < DAILY_SIZE) {
        throw new Error(`Not enough approved questions (${ids.length}/${DAILY_SIZE})`);
      }
      await p!.query(
        `INSERT INTO daily_challenges (challenge_date, question_ids) VALUES ($1, $2)`,
        [date, ids]
      );
      return ids;
    } catch (err) {
      if (err instanceof Error && err.message.includes("Not enough")) throw err;
      /* fall through */
    }
  }

  if (memDailyChallenges.has(date)) return memDailyChallenges.get(date)!;
  const approved = getApprovedFromJson();
  const recent = [...memDailyChallenges.values()].flat();
  const ids = pickDailyQuestionIds(approved, date, recent);
  if (ids.length < DAILY_SIZE) {
    throw new Error(`Not enough approved questions (${ids.length}/${DAILY_SIZE})`);
  }
  memDailyChallenges.set(date, ids);
  return ids;
}

export async function getApprovedQuestions(): Promise<QuizQuestionRecord[]> {
  if (await dbAvailable()) {
    try {
      const p = await getPool();
      const { rows } = await p!.query(
        `SELECT id, format, prompt, options, correct_answer, explanation,
                article_num, chapter_num, article_hash, difficulty, status
         FROM quiz_questions WHERE status = 'approved' ORDER BY id`
      );
      if (rows.length > 0) return rows.map(mapRow);
    } catch {
      /* fall through */
    }
  }
  return getApprovedFromJson();
}

function publicForSession(questions: QuizQuestionRecord[], sessionId: string): QuizQuestionPublic[] {
  return questions.map((q) => toPublicQuestion(presentQuestion(q, sessionId)));
}

export async function getDailyChallengePublic(date: string = todayNairobi()) {
  const ids = await ensureDailyChallenge(date);
  const questions = await loadQuestionsByIds(ids);
  return {
    date,
    questionIds: ids,
    questions: publicForSession(questions, `daily-preview:${date}`),
    total: questions.length,
  };
}

export async function quizBankAvailable(): Promise<boolean> {
  const approved = await getApprovedQuestions();
  return approved.length >= DAILY_SIZE;
}

// ─── Players ──────────────────────────────────────────────────────────────────

async function ensurePlayer(playerId: string) {
  if (await dbAvailable()) {
    try {
      const p = await getPool();
      await p!.query(
        `INSERT INTO players (id) VALUES ($1) ON CONFLICT (id) DO NOTHING`,
        [playerId]
      );
      return;
    } catch {
      /* fall through */
    }
  }
  memEnsurePlayer(playerId);
}

// ─── Sessions ─────────────────────────────────────────────────────────────────

async function createSession(
  mode: QuizSessionMode,
  questionIds: number[],
  playerId: string,
  opts: { challengeDate?: string; hostPlayerId?: string; code?: string; expiresHours?: number } = {}
) {
  const id = randomUUID();
  const expiresAt =
    mode === "friend"
      ? new Date(Date.now() + (opts.expiresHours ?? 48) * 3600 * 1000).toISOString()
      : null;

  await ensurePlayer(playerId);

  if (await useQuizDb()) {
    try {
      const p = await getPool();
      await p!.query(
        `INSERT INTO quiz_sessions (id, mode, challenge_code, challenge_date, question_ids, host_player_id, status, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, 'active', $7)`,
        [
          id,
          mode,
          opts.code ?? null,
          opts.challengeDate ?? null,
          questionIds,
          opts.hostPlayerId ?? (mode === "friend" ? playerId : null),
          expiresAt,
        ]
      );
      await p!.query(
        `INSERT INTO quiz_session_players (session_id, player_id) VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [id, playerId]
      );
      return id;
    } catch {
      /* fall through */
    }
  }

  const session: MemSession = {
    id,
    mode,
    challenge_code: opts.code ?? null,
    challenge_date: opts.challengeDate ?? null,
    question_ids: questionIds,
    host_player_id: opts.hostPlayerId ?? (mode === "friend" ? playerId : null),
    status: "active",
    expires_at: expiresAt,
    players: new Map([[playerId, { started_at: new Date().toISOString(), score: null, completed_at: null }]]),
    answers: new Map([[playerId, new Map()]]),
  };
  memSessions.set(id, session);
  return id;
}

export async function startDailySession(playerId: string) {
  if (!(await quizBankAvailable())) {
    throw new Error("Quiz bank not available. Run npm run bootstrap-quiz-bank.");
  }
  const date = todayNairobi();
  const existingId = await findActiveDailySession(playerId, date);
  if (existingId) {
    const session = await getSession(existingId);
    if (session) {
      const questions = await loadQuestionsByIds(session.question_ids);
      return {
        sessionId: existingId,
        date,
        questions: publicForSession(questions, existingId),
        total: questions.length,
      };
    }
  }
  const questionIds = await ensureDailyChallenge(date);
  const sessionId = await createSession("daily", questionIds, playerId, { challengeDate: date });
  const questions = await loadQuestionsByIds(questionIds);
  return {
    sessionId,
    date,
    questions: publicForSession(questions, sessionId),
    total: questions.length,
  };
}

async function recentFriendQuestionSets(hostPlayerId: string): Promise<number[][]> {
  if (await useQuizDb()) {
    try {
      const p = await getPool();
      const { rows } = await p!.query(
        `SELECT question_ids FROM quiz_sessions
         WHERE mode = 'friend' AND host_player_id = $1
         ORDER BY created_at DESC
         LIMIT 20`,
        [hostPlayerId]
      );
      return rows.map((r: { question_ids: unknown[] }) => r.question_ids.map(Number));
    } catch {
      /* fall through */
    }
  }
  const sets: number[][] = [];
  for (const s of memSessions.values()) {
    if (s.mode === "friend" && s.host_player_id === hostPlayerId) {
      sets.push(s.question_ids.map(Number));
    }
  }
  return sets.reverse();
}

/** Friend quizzes skip today's daily set and this host's earlier friend sets. */
async function pickFriendQuestionIds(hostPlayerId: string, date: string): Promise<number[]> {
  const approved = await getApprovedQuestions();
  const dailyIds = (await ensureDailyChallenge(date)).map(Number);
  const previous = await recentFriendQuestionSets(hostPlayerId);
  const exclude = new Set<number>(dailyIds);

  const remaining = (blocked: Set<number>) => approved.filter((q) => !blocked.has(q.id)).length;

  for (const ids of previous) {
    const trial = new Set(exclude);
    for (const id of ids) trial.add(id);
    if (remaining(trial) < DAILY_SIZE) break;
    for (const id of ids) exclude.add(id);
  }

  const seed = `friend-${hostPlayerId}-${date}-${randomUUID()}`;
  let picked = pickDailyQuestionIds(approved, seed, [...exclude]);
  if (picked.length < DAILY_SIZE) {
    picked = pickDailyQuestionIds(approved, seed, dailyIds);
  }
  if (picked.length < DAILY_SIZE) {
    throw new Error(`Not enough approved questions (${picked.length}/${DAILY_SIZE})`);
  }

  const dailyKey = dailyIds.slice().sort((a, b) => a - b).join(",");
  const pickedKey = picked.slice().sort((a, b) => a - b).join(",");
  if (pickedKey === dailyKey) {
    const alt = pickDailyQuestionIds(approved, `${seed}-alt`, dailyIds);
    if (alt.length >= DAILY_SIZE) return alt;
  }
  return picked;
}

export async function createFriendSession(hostPlayerId: string) {
  if (!(await quizBankAvailable())) {
    throw new Error("Quiz bank not available.");
  }
  const date = todayNairobi();
  const questionIds = await pickFriendQuestionIds(hostPlayerId, date);

  let code = generateFriendCode();
  for (let attempt = 0; attempt < 5; attempt++) {
    if (await useQuizDb()) {
      try {
        const p = await getPool();
        const clash = await p!.query(
          `SELECT id FROM quiz_sessions WHERE challenge_code = $1 AND status = 'active'`,
          [code]
        );
        if (clash.rows.length === 0) break;
        code = generateFriendCode();
      } catch {
        break;
      }
    } else {
      const clash = [...memSessions.values()].some(
        (s) => s.challenge_code === code && s.status === "active"
      );
      if (!clash) break;
      code = generateFriendCode();
    }
  }

  const sessionId = await createSession("friend", questionIds, hostPlayerId, {
    code,
    hostPlayerId,
    expiresHours: 48,
  });

  return { sessionId, code, questionIds, date };
}

export async function joinFriendSession(code: string, playerId: string) {
  await ensurePlayer(playerId);

  if (await useQuizDb()) {
    try {
      const p = await getPool();
      const { rows } = await p!.query(
        `SELECT id, question_ids, status, expires_at FROM quiz_sessions
         WHERE challenge_code = $1 AND mode = 'friend' AND status = 'active'`,
        [code]
      );
      if (!rows[0]) throw new Error("Invalid or expired challenge code.");
      if (rows[0].expires_at && new Date(rows[0].expires_at) < new Date()) {
        throw new Error("This challenge has expired.");
      }
      const sessionId = rows[0].id;
      const { rows: existing } = await p!.query(
        `SELECT player_id FROM quiz_session_players WHERE session_id = $1`,
        [sessionId]
      );
      if (existing.length >= 2 && !existing.some((r: { player_id: string }) => r.player_id === playerId)) {
        throw new Error("This challenge already has two players.");
      }
      await p!.query(
        `INSERT INTO quiz_session_players (session_id, player_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [sessionId, playerId]
      );
      const questions = await loadQuestionsByIds((rows[0].question_ids as unknown[]).map(Number));
      return {
        sessionId,
        questions: publicForSession(questions, sessionId),
        total: questions.length,
      };
    } catch (err) {
      if (err instanceof Error && err.message.includes("Invalid")) throw err;
      if (err instanceof Error && err.message.includes("expired")) throw err;
      if (err instanceof Error && err.message.includes("two players")) throw err;
      /* fall through */
    }
  }

  const session = [...memSessions.values()].find(
    (s) => s.challenge_code === code && s.mode === "friend" && s.status === "active"
  );
  if (!session) throw new Error("Invalid or expired challenge code.");
  if (session.expires_at && new Date(session.expires_at) < new Date()) {
    throw new Error("This challenge has expired.");
  }
  if (session.players.size >= 2 && !session.players.has(playerId)) {
    throw new Error("This challenge already has two players.");
  }
  if (!session.players.has(playerId)) {
    session.players.set(playerId, {
      started_at: new Date().toISOString(),
      score: null,
      completed_at: null,
    });
    session.answers.set(playerId, new Map());
  }
  const questions = await loadQuestionsByIds(session.question_ids);
  return {
    sessionId: session.id,
    questions: publicForSession(questions, session.id),
    total: questions.length,
  };
}

export async function getSessionState(sessionId: string, playerId: string) {
  const session = await getSession(sessionId);
  if (!session) throw new Error("Session not found.");
  const answers = await getPlayerAnswers(sessionId, playerId);
  const answeredIds = answers.map((a) => a.question_id);
  const questions = await loadQuestionsByIds(session.question_ids);
  const remaining = questions
    .filter((q) => !answeredIds.map(Number).includes(q.id))
    .map((q) => toPublicQuestion(presentQuestion(q, sessionId)));
  const completed = session.players.get(playerId)?.completed_at != null;
  const correctCount = answers.filter((a) => a.is_correct).length;
  return {
    sessionId,
    mode: session.mode,
    questionIds: session.question_ids,
    answeredIds,
    answeredCount: answeredIds.length,
    correctCount,
    remaining,
    allQuestions: publicForSession(questions, sessionId),
    challengeCode: session.challenge_code,
    score: session.players.get(playerId)?.score ?? null,
    completed,
  };
}

async function getSession(sessionId: string): Promise<MemSession | null> {
  if (await useQuizDb()) {
    try {
      const p = await getPool();
      const { rows } = await p!.query(
        `SELECT id, mode, challenge_code, challenge_date, question_ids, host_player_id, status, expires_at
         FROM quiz_sessions WHERE id = $1`,
        [sessionId]
      );
      if (rows[0]) {
        const { rows: players } = await p!.query(
          `SELECT player_id, score, started_at, completed_at FROM quiz_session_players WHERE session_id = $1`,
          [sessionId]
        );
        const mem: MemSession = {
          id: rows[0].id,
          mode: rows[0].mode,
          challenge_code: rows[0].challenge_code,
          challenge_date: rows[0].challenge_date
            ? String(rows[0].challenge_date).slice(0, 10)
            : null,
          question_ids: (rows[0].question_ids as unknown[]).map(Number),
          host_player_id: rows[0].host_player_id,
          status: rows[0].status,
          expires_at: rows[0].expires_at?.toISOString?.() ?? rows[0].expires_at,
          players: new Map(),
          answers: new Map(),
        };
        for (const pl of players) {
          mem.players.set(pl.player_id, {
            started_at: pl.started_at,
            score: pl.score,
            completed_at: pl.completed_at,
          });
        }
        return mem;
      }
    } catch {
      /* fall through */
    }
  }
  return memSessions.get(sessionId) ?? null;
}

async function getPlayerAnswers(sessionId: string, playerId: string) {
  const merged = new Map<
    number,
    { question_id: number; chosen_answer: string; is_correct: boolean }
  >();

  if (await useQuizDb()) {
    try {
      const p = await getPool();
      const { rows } = await p!.query(
        `SELECT question_id, chosen_answer, is_correct FROM quiz_answers
         WHERE session_id = $1 AND player_id = $2 ORDER BY question_id`,
        [sessionId, playerId]
      );
      for (const r of rows as Array<{
        question_id: number;
        chosen_answer: string;
        is_correct: boolean;
      }>) {
        merged.set(r.question_id, {
          question_id: r.question_id,
          chosen_answer: r.chosen_answer,
          is_correct: r.is_correct,
        });
      }
    } catch {
      /* fall through */
    }
  }

  const memMap = memSessions.get(sessionId)?.answers.get(playerId);
  if (memMap) {
    for (const [question_id, v] of memMap) {
      merged.set(question_id, {
        question_id,
        chosen_answer: v.chosen,
        is_correct: v.is_correct,
      });
    }
  }

  return [...merged.values()].sort((a, b) => a.question_id - b.question_id);
}

export async function submitAnswer(
  sessionId: string,
  playerId: string,
  questionId: number,
  chosen: string
): Promise<QuizAnswerResult> {
  const session = await getSession(sessionId);
  if (!session) throw new Error("Session not found.");
  if (session.status !== "active") throw new Error("Session is no longer active.");
  if (!session.question_ids.map(Number).includes(Number(questionId))) {
    throw new Error("Question not in this session.");
  }

  const existing = await getPlayerAnswers(sessionId, playerId);
  if (existing.some((a) => a.question_id === questionId)) {
    throw new Error("Question already answered.");
  }

  const stored = await loadQuestionById(questionId);
  if (!stored) throw new Error("Question not found.");
  const question = presentQuestion(stored, sessionId);
  const isCorrect = gradeAnswer(question, chosen);

  if (await useQuizDb()) {
    try {
      const p = await getPool();
      await p!.query(
        `INSERT INTO quiz_answers (session_id, player_id, question_id, chosen_answer, is_correct)
         VALUES ($1, $2, $3, $4, $5)`,
        [sessionId, playerId, questionId, chosen.trim(), isCorrect]
      );
      return {
        correct: isCorrect,
        explanation: question.explanation,
        correctAnswer: question.correct_answer,
        article_num: question.article_num,
        chapter_num: question.chapter_num,
      };
    } catch (err) {
      if (err instanceof Error && err.message.includes("duplicate")) {
        throw new Error("Question already answered.");
      }
      /* fall through to memory */
    }
  }

  const mem = ensureMemSession(session);
  if (!mem.answers.has(playerId)) mem.answers.set(playerId, new Map());
  mem.answers.get(playerId)!.set(questionId, { chosen: chosen.trim(), is_correct: isCorrect });

  return {
    correct: isCorrect,
    explanation: question.explanation,
    correctAnswer: question.correct_answer,
    article_num: question.article_num,
    chapter_num: question.chapter_num,
  };
}

export async function completeSession(sessionId: string, playerId: string): Promise<QuizSessionResults> {
  const session = await getSession(sessionId);
  if (!session) throw new Error("Session not found.");

  const answers = await getPlayerAnswers(sessionId, playerId);
  const score = answers.filter((a) => a.is_correct).length;
  const total = session.question_ids.length;

  if (await useQuizDb()) {
    try {
      const p = await getPool();
      await p!.query(
        `UPDATE quiz_session_players SET score = $1, completed_at = NOW()
         WHERE session_id = $2 AND player_id = $3`,
        [score, sessionId, playerId]
      );
      if (session.mode === "daily") {
        const date = session.challenge_date ?? todayNairobi();
        await p!.query(
          `INSERT INTO player_play_log (player_id, played_date, session_id) VALUES ($1, $2, $3)
           ON CONFLICT DO NOTHING`,
          [playerId, date, sessionId]
        );
      }
    } catch {
      /* fall through */
    }
  }

  const mem = memSessions.get(sessionId);
  if (mem?.players.has(playerId)) {
    const pl = mem.players.get(playerId)!;
    pl.score = score;
    pl.completed_at = new Date().toISOString();
  }
  if (session.mode === "daily" && !(await useQuizDb())) {
    const date = session.challenge_date ?? todayNairobi();
    if (!memPlayLog.has(playerId)) memPlayLog.set(playerId, new Set());
    memPlayLog.get(playerId)!.add(date);
  }

  return getSessionResults(sessionId, playerId);
}

export async function getSessionResults(
  sessionId: string,
  playerId: string
): Promise<QuizSessionResults> {
  const session = await getSession(sessionId);
  if (!session) throw new Error("Session not found.");

  const answers = await getPlayerAnswers(sessionId, playerId);
  const answerMap = new Map(answers.map((a) => [a.question_id, a]));
  const questions = await loadQuestionsByIds(session.question_ids);

  const breakdown = questions.map((raw) => {
    const q = presentQuestion(raw, sessionId);
    const a = answerMap.get(q.id);
    return {
      questionId: q.id,
      prompt: q.prompt,
      format: q.format,
      chosen: a?.chosen_answer ?? "",
      correct: a?.is_correct ?? false,
      correctAnswer: q.correct_answer,
      explanation: q.explanation,
      article_num: q.article_num,
      chapter_num: q.chapter_num,
    };
  });

  const score = answers.filter((a) => a.is_correct).length;
  const total = session.question_ids.length;

  let players: QuizSessionResults["players"];
  if (session.mode === "friend") {
    players = [];
    if (await useQuizDb()) {
      try {
        const p = await getPool();
        const { rows } = await p!.query(
          `SELECT player_id, score, completed_at FROM quiz_session_players WHERE session_id = $1`,
          [sessionId]
        );
        players = rows.map((r: { player_id: string; score: number | null; completed_at: string | null }) => ({
          playerId: r.player_id,
          score: r.score,
          completed: r.completed_at != null,
        }));
      } catch {
        /* fall through */
      }
    }
    if (!players?.length) {
      players = [...session.players.entries()].map(([pid, pl]) => ({
        playerId: pid,
        score: pl.score,
        completed: pl.completed_at != null,
      }));
    }
  }

  return {
    sessionId,
    mode: session.mode,
    score,
    total,
    breakdown,
    players,
  };
}

export async function getStreak(playerId: string): Promise<StreakInfo> {
  const dates = last7DatesNairobi();
  const played = new Set<string>();

  if (await useQuizDb()) {
    try {
      const p = await getPool();
      const { rows } = await p!.query(
        `SELECT played_date::text FROM player_play_log
         WHERE player_id = $1 AND played_date >= CURRENT_DATE - INTERVAL '6 days'`,
        [playerId]
      );
      for (const r of rows as Array<{ played_date: string }>) {
        played.add(r.played_date.slice(0, 10));
      }
    } catch {
      /* fall through */
    }
  }

  const memDates = memPlayLog.get(playerId);
  if (memDates) {
    for (const d of memDates) played.add(d);
  }

  const playedInWindow = dates.filter((d) => played.has(d));
  return { playedLast7: playedInWindow.length, dates: playedInWindow };
}

export { hashPrompt };
