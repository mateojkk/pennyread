import Database from 'libsql';
import { config } from './config.js';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';

export type DB = Database.Database;
export const uid = () => randomUUID();
export const nowIso = () => new Date().toISOString();

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL, username TEXT, bio TEXT NOT NULL DEFAULT '',
  ckb_address TEXT, starter_granted_at TEXT, starter_tx TEXT, last_seen_at TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS categories (id TEXT PRIMARY KEY, name TEXT NOT NULL, chat_label TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS pieces (
  id TEXT PRIMARY KEY, publisher_id TEXT NOT NULL REFERENCES users(id),
  category_id TEXT NOT NULL REFERENCES categories(id), title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL,
  content_hash TEXT, anchor_tx TEXT, anchored_at TEXT, anchor_error TEXT
);
CREATE TABLE IF NOT EXISTS sections (
  id TEXT PRIMARY KEY, piece_id TEXT NOT NULL REFERENCES pieces(id), idx INTEGER NOT NULL,
  title TEXT NOT NULL, body TEXT NOT NULL, price_shannons TEXT NOT NULL, is_free INTEGER NOT NULL DEFAULT 0,
  UNIQUE (piece_id, idx)
);
CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), kind TEXT NOT NULL, ref_id TEXT NOT NULL,
  amount_shannons TEXT NOT NULL, invoice_string TEXT NOT NULL, payment_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'open', expires_at TEXT NOT NULL, paid_at TEXT, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_invoices_lookup ON invoices (user_id, kind, ref_id);
CREATE TABLE IF NOT EXISTS unlocks (
  user_id TEXT NOT NULL, section_id TEXT NOT NULL, invoice_id TEXT NOT NULL, created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, section_id)
);
CREATE TABLE IF NOT EXISTS chats (
  id TEXT PRIMARY KEY, piece_id TEXT NOT NULL, reader_id TEXT NOT NULL, publisher_id TEXT NOT NULL,
  cap_shannons TEXT NOT NULL, spent_shannons TEXT NOT NULL DEFAULT '0', rate_shannons TEXT NOT NULL,
  block_seconds INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'active',
  started_at TEXT NOT NULL, started_ms INTEGER NOT NULL, next_bill_ms INTEGER NOT NULL,
  publisher_seen_ms INTEGER NOT NULL, pending_invoice_id TEXT, pending_since_ms INTEGER,
  warned INTEGER NOT NULL DEFAULT 0, ended_at TEXT, stop_reason TEXT, receipt_id TEXT
);
CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY, chat_id TEXT NOT NULL, sender_id TEXT NOT NULL, role TEXT NOT NULL,
  text TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ledger (
  id TEXT PRIMARY KEY, publisher_id TEXT NOT NULL, piece_id TEXT NOT NULL, reader_id TEXT NOT NULL,
  source TEXT NOT NULL, ref_id TEXT NOT NULL, label TEXT NOT NULL, amount_shannons TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ledger_publisher ON ledger (publisher_id, created_at);
CREATE TABLE IF NOT EXISTS payouts (
  id TEXT PRIMARY KEY, publisher_id TEXT NOT NULL, payment_hash TEXT NOT NULL UNIQUE, invoice_string TEXT NOT NULL,
  amount_shannons TEXT NOT NULL, fee_shannons TEXT NOT NULL DEFAULT '0', status TEXT NOT NULL,
  error TEXT, created_at TEXT NOT NULL, paid_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_payouts_publisher ON payouts (publisher_id);
CREATE TABLE IF NOT EXISTS receipts (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, ref_id TEXT NOT NULL,
  title TEXT NOT NULL, total_shannons TEXT NOT NULL, detail TEXT NOT NULL, created_at TEXT NOT NULL
);
`;

export function openDb(path: string): DB {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  // Turso embedded replica: local file synced with the remote primary when
  // TURSO_DATABASE_URL is set; plain local libSQL/SQLite otherwise.
  const replica = path !== ':memory:' && config.tursoDatabaseUrl ? { syncUrl: config.tursoDatabaseUrl, authToken: config.tursoAuthToken || undefined } : undefined;
  const db = new Database(path, replica as Database.Options);
  if (replica) {
    const sync = () => { try { void Promise.resolve(db.sync()).catch(() => undefined); } catch { /* keep serving the local replica */ } };
    sync();
    const timer = setInterval(sync, 60_000);
    timer.unref?.();
  }
  if (!replica) db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  // Lightweight migration for databases created before these columns existed.
  for (const [col, ddl] of [['content_hash', 'TEXT'], ['anchor_tx', 'TEXT'], ['anchored_at', 'TEXT'], ['anchor_error', 'TEXT']]) {
    ensureColumn(db, 'pieces', col, ddl);
  }
  ensureColumn(db, 'users', 'username', 'TEXT');
  ensureColumn(db, 'users', 'bio', "TEXT NOT NULL DEFAULT ''");
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(username)');
  return db;
}

function ensureColumn(db: DB, table: string, column: string, ddl: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
}

export interface UserRow {
  id: string;
  email: string;
  display_name: string;
  username: string | null;
  bio: string;
  ckb_address: string | null;
  starter_granted_at: string | null;
  last_seen_at: string | null;
  created_at: string;
}
