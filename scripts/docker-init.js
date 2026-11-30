import { ADMIN_EMAIL, database, hashPassword } from '../server/db.js';

const db = await database();
const existing = (await db.execute({sql: 'SELECT admin FROM users WHERE email=?', args: [ADMIN_EMAIL]})).rows[0];
if (existing) {
  if (!existing.admin) throw Error('Reserved administrator email exists without staff access.');
  console.log('Existing administrator retained.');
} else {
  const password = process.env.CIVICFIX_ADMIN_PASSWORD;
  if (!password || password.length < 8 || password.length > 256) {
    throw Error('Set CIVICFIX_ADMIN_PASSWORD to a password between 8 and 256 characters.');
  }
  await db.execute({
    sql: 'INSERT INTO users(name,email,password,admin) VALUES (?,?,?,1) ON CONFLICT(email) DO NOTHING',
    args: ['CivicFix Administrator', ADMIN_EMAIL, await hashPassword(password)]
  });
  console.log('Local administrator initialized.');
}
