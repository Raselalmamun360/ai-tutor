import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

export type Db = DatabaseSync;

export interface Device { id: string; user_id: string | null }
export interface User {
  id: string; porio_sub: string; name: string; email: string;
  plan_expires_at: number; blocked: number; created_at: number;
}

export function openDb(path: string): Db {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, porio_sub TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL, email TEXT NOT NULL,
      plan_expires_at INTEGER NOT NULL DEFAULT 0,
      blocked INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS devices (
      id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE,
      user_id TEXT REFERENCES users(id), created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS usage (
      subject TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL,
      PRIMARY KEY (subject, day)
    );
    CREATE TABLE IF NOT EXISTS oauth_states (
      state_hash TEXT PRIMARY KEY, porio_verifier TEXT NOT NULL,
      app_challenge TEXT NOT NULL, expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS login_codes (
      code_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
      app_challenge TEXT NOT NULL, expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS provider_keys (
      id INTEGER PRIMARY KEY, provider TEXT NOT NULL, label TEXT NOT NULL,
      secret_enc TEXT NOT NULL, last4 TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1, cooldown_until INTEGER NOT NULL DEFAULT 0,
      last_used_at INTEGER NOT NULL DEFAULT 0, last_error TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS lesson_index (
      key TEXT PRIMARY KEY, data TEXT NOT NULL, fetched_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS lesson_texts (
      year TEXT NOT NULL, key TEXT NOT NULL, class INTEGER NOT NULL, title TEXT NOT NULL, text TEXT NOT NULL,
      fetched_at INTEGER NOT NULL, uses INTEGER NOT NULL DEFAULT 1, last_used_at INTEGER NOT NULL,
      PRIMARY KEY (year, key)
    );
    CREATE TABLE IF NOT EXISTS nctb_books (
      year TEXT NOT NULL, class INTEGER NOT NULL, position INTEGER NOT NULL, session TEXT NOT NULL,
      name TEXT NOT NULL, name_en TEXT NOT NULL, link TEXT NOT NULL, link_en TEXT NOT NULL,
      fetched_at INTEGER NOT NULL, PRIMARY KEY (year, class, position)
    );
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `);
  return db;
}

/** Calendar day in Dhaka (UTC+6, no daylight saving). */
export const dhakaDay = (now: number) => new Date(now + 6 * 3600_000).toISOString().slice(0, 10);

/** Counts one message if under the limit. Returns the new count, or null when the limit is reached. */
export function reserveUsage(db: Db, subject: string, day: string, limit: number): number | null {
  if (limit <= 0) return null;
  const row = db.prepare(`
    INSERT INTO usage (subject, day, count) VALUES (?, ?, 1)
    ON CONFLICT (subject, day) DO UPDATE SET count = count + 1 WHERE count < ?
    RETURNING count`).get(subject, day, limit) as { count: number } | undefined;
  return row?.count ?? null;
}

export function releaseUsage(db: Db, subject: string, day: string) {
  db.prepare("UPDATE usage SET count = max(count - 1, 0) WHERE subject = ? AND day = ?").run(subject, day);
}

export function getUsage(db: Db, subject: string, day: string): number {
  const row = db.prepare("SELECT count FROM usage WHERE subject = ? AND day = ?").get(subject, day);
  return (row as { count: number } | undefined)?.count ?? 0;
}
