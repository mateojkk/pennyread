import type { FastifyRequest } from 'fastify';
import { ApiError } from './errors.js';
import { nowIso, uid, type DB, type UserRow } from './db.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * DEMO-GRADE IDENTITY: the client sends x-user-email (and optionally x-ckb-address).
 * The server trusts it. Replace this one file once we know how to verify a KeyWay session
 * (spike S5). Nothing else depends on how the user is identified.
 */
export function userFromEmail(db: DB, emailRaw: unknown): UserRow | null {
  if (typeof emailRaw !== 'string') return null;
  const email = emailRaw.trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 200) return null;
  const found = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as UserRow | undefined;
  if (found) return found;
  const id = uid();
  db.prepare('INSERT INTO users (id, email, display_name, created_at) VALUES (?, ?, ?, ?)').run(
    id,
    email,
    email.split('@')[0],
    nowIso(),
  );
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow;
}

export function optionalUser(db: DB, req: FastifyRequest): UserRow | null {
  return userFromEmail(db, req.headers['x-user-email']);
}

export function requireUser(db: DB, req: FastifyRequest): UserRow {
  const user = optionalUser(db, req);
  if (!user) throw new ApiError(401, 'UNAUTHENTICATED', 'Please sign in.');
  return user;
}
