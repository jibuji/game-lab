// the leaderboard's schema: one row per player per level, their best
export async function migrate(sql) {
  await sql`CREATE TABLE IF NOT EXISTS best (user_id TEXT NOT NULL, name TEXT, level INTEGER NOT NULL, score INTEGER NOT NULL, stars INTEGER NOT NULL DEFAULT 0, wave INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, PRIMARY KEY (user_id, level))`;
  await sql`CREATE INDEX IF NOT EXISTS best_level_score ON best (level, score DESC)`;
}
