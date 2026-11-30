import { ADMIN_EMAIL, database, hashPassword } from '../server/db.js';

const option = process.argv[2]?.trim().toLowerCase();

if (!option) {
  console.error('Use npm run admin -- --setup or npm run admin -- staff@example.com.');
  process.exitCode = 1;
} else if (option === '--setup') {
  const local = !process.env.TURSO_DATABASE_URL && !process.env.VERCEL && process.env.NODE_ENV !== 'production';
  const password = process.env.CIVICFIX_ADMIN_PASSWORD || (local ? 'admin@1234' : undefined);
  if (!password || password.length < 8 || password.length > 256) {
    throw Error('Set CIVICFIX_ADMIN_PASSWORD to a password between 8 and 256 characters.');
  }
  const db = await database();
  const result = await db.execute({
    sql: 'INSERT INTO users(name,email,password,admin) VALUES (?,?,?,1) ON CONFLICT(email) DO NOTHING',
    args: ['CivicFix Administrator', ADMIN_EMAIL, await hashPassword(password)],
  });
  if (!result.rowsAffected) {
    console.error('That account already exists. Setup did not change its credentials or access.');
    process.exitCode = 1;
  } else {
    console.log('Staff account created for ' + ADMIN_EMAIL);
  }
} else {
  const result = await (await database()).execute({
    sql: 'UPDATE users SET admin=1 WHERE email=?',
    args: [option],
  });
  if (!result.rowsAffected) {
    console.error('Register that account first.');
    process.exitCode = 1;
  } else {
    console.log('Staff access enabled for ' + option);
  }
}
