const STORAGE_KEY = "katiba_player_id";
const DAILY_SESSION_KEY = "katiba_daily_session";

export function getPlayerId(): string {
  if (typeof window === "undefined") return "";
  let id = localStorage.getItem(STORAGE_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(STORAGE_KEY, id);
  }
  return id;
}

export type DailySessionCache = {
  date: string;
  sessionId: string;
};

export function getDailySessionCache(): DailySessionCache | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(DAILY_SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as DailySessionCache;
  } catch {
    return null;
  }
}

export function setDailySessionCache(date: string, sessionId: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(DAILY_SESSION_KEY, JSON.stringify({ date, sessionId }));
}

export function clearDailySessionCache() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(DAILY_SESSION_KEY);
}
