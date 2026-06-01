/**
 * Read a server env var (trimmed). Strips accidental wrapping quotes
 * from copy-paste into Vercel/Railway dashboards.
 */
export function getEnv(name: string): string | undefined {
  const raw = process.env[name];
  if (raw == null || raw === "") return undefined;
  let value = raw.trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }
  return value || undefined;
}
