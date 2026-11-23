export type QuizFormat = "mcq" | "tf" | "fill";

export type QuizOption = { id: string; text: string };

export type QuizQuestionRecord = {
  id: number;
  format: QuizFormat;
  prompt: string;
  options: QuizOption[] | null;
  correct_answer: string;
  explanation: string;
  article_num: number;
  chapter_num: number;
  article_hash: string;
  difficulty: number;
  status: "draft" | "approved" | "rejected";
};

/** Public question payload — never includes correct_answer */
export type QuizQuestionPublic = {
  id: number;
  format: QuizFormat;
  prompt: string;
  options: QuizOption[] | null;
  article_num: number;
  chapter_num: number;
};

export type QuizSessionMode = "daily" | "friend";

export type QuizAnswerResult = {
  correct: boolean;
  explanation: string;
  correctAnswer: string;
  article_num: number;
  chapter_num: number;
};

export type QuizQuestionBreakdown = {
  questionId: number;
  prompt: string;
  format: QuizFormat;
  chosen: string;
  correct: boolean;
  correctAnswer: string;
  explanation: string;
  article_num: number;
  chapter_num: number;
};

export type QuizSessionResults = {
  sessionId: string;
  mode: QuizSessionMode;
  score: number;
  total: number;
  breakdown: QuizQuestionBreakdown[];
  players?: Array<{ playerId: string; score: number | null; completed: boolean }>;
};

export type StreakInfo = {
  playedLast7: number;
  dates: string[];
};
