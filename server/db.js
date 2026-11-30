import { createClient } from '@libsql/client';
import { mkdirSync } from 'node:fs';
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';

export const ADMIN_EMAIL = 'civicfix@gmail.com';

const derive = promisify(scrypt);
let client;
let ready;

export async function database() {
  if (!client) {
    const url = process.env.TURSO_DATABASE_URL;
    if (process.env.VERCEL && (!url || url.startsWith('file:'))) throw Error('Configure a remote Turso database on Vercel.');
    if (!url) mkdirSync('.data', { recursive: true });
    client = createClient({ url: url || 'file:.data/civicfix.db', authToken: process.env.TURSO_AUTH_TOKEN });
  }
  ready ??= client.batch([
    'CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, password TEXT NOT NULL, admin INTEGER NOT NULL DEFAULT 0)',
    'CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires INTEGER NOT NULL)',
    "CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, owner INTEGER NOT NULL, title TEXT NOT NULL, category TEXT NOT NULL, location TEXT NOT NULL, description TEXT NOT NULL, image TEXT, status TEXT NOT NULL DEFAULT 'Pending', created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, rating INTEGER, feedback TEXT, feedbackDate TEXT)",
    'CREATE INDEX IF NOT EXISTS reports_owner ON reports(owner)',
    'CREATE TABLE IF NOT EXISTS attempts (key TEXT PRIMARY KEY, hits INTEGER, expires INTEGER)',
    'CREATE TABLE IF NOT EXISTS password_resets (email TEXT PRIMARY KEY, code_hash TEXT, expires INTEGER NOT NULL, issued INTEGER NOT NULL, tries INTEGER NOT NULL, reset_token TEXT)'
  ], 'write').catch(error => { ready = undefined; throw error; });
  await ready;
  return client;
}

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = await derive(password, salt, 64);
  return salt + '.' + hash.toString('hex');
}
export async function matches(password, stored) {
  const [salt, hash] = stored.split('.');
  return timingSafeEqual(await derive(password, salt, 64), Buffer.from(hash, 'hex'));
}
export const digest = value => createHash('sha256').update(value).digest('hex');
