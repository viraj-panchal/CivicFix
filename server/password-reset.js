import { randomInt, randomBytes, createHmac } from 'node:crypto';
import { digest, hashPassword } from './db.js';

const generic = 'If this email is registered, a six-digit OTP will be sent. Check your inbox and spam folder.';
const invalid = 'Invalid or expired OTP. Request a new code if needed.';
const fail = (status,message) => { throw Object.assign(Error(message), {status}); };
const emailOf = value => {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400,'Enter a valid email address.');
  return email;
};
const codeHash = (email,code) => createHmac('sha256',process.env.CIVICFIX_OTP_SECRET).update(email+'\0'+code).digest('hex');
const validPassword = p => typeof p === 'string' && p.length >= 8 && p.length <= 256 && /[A-Z]/.test(p) && /[^a-zA-Z0-9\s]/.test(p);
async function deliver(email,code) {
  const response = await fetch('https://api.resend.com/emails', {
    method:'POST', headers:{Authorization:'Bearer '+process.env.CIVICFIX_RESEND_API_KEY,'Content-Type':'application/json'},
    body:JSON.stringify({from:process.env.CIVICFIX_EMAIL_FROM,to:[email],subject:'CivicFix password reset code',text:`Your CivicFix verification code is ${code}. It expires in 10 minutes. Do not share this code. If you did not request a password reset, ignore this email.`}),
    signal:AbortSignal.timeout(10000)
  });
  if (!response.ok) { console.error('OTP email provider returned',response.status); throw Error('Email delivery failed'); }
}
export async function passwordReset(db,b,req) {
  const email = emailOf(b.email), now = Date.now();
  const q = (sql,...args) => db.execute({sql,args});
  if (!process.env.CIVICFIX_OTP_SECRET || process.env.CIVICFIX_OTP_SECRET.length < 32 || !process.env.CIVICFIX_RESEND_API_KEY || !process.env.CIVICFIX_EMAIL_FROM) fail(503,'Password reset email is not configured. Contact support.');
  if (b.action === 'reset-send') {
    await q('DELETE FROM password_resets WHERE expires<=?',now);
    await q('DELETE FROM attempts WHERE expires<=?',now);
    const ip = process.env.VERCEL ? String(req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown') : String(req.socket?.remoteAddress || 'unknown');
    for (const [key,max] of [['reset-email:'+email,5],['reset-ip:'+ip,30]]) {
      const rate = await q('INSERT INTO attempts VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits',digest(key),now+3600000);
      if (Number(rate.rows[0].hits)>max) fail(429,'Too many requests. Try again later.');
    }
    const account = (await q('SELECT id FROM users WHERE email=?',email)).rows[0];
    const code = String(randomInt(0,1000000)).padStart(6,'0');
    const hash = codeHash(email,code);
    // Also store a challenge for unknown emails so cooldown responses match.
    const result = await q('INSERT INTO password_resets(email,code_hash,expires,issued,tries,reset_token) VALUES (?,?,?,?,5,NULL) ON CONFLICT(email) DO UPDATE SET code_hash=excluded.code_hash,expires=excluded.expires,issued=excluded.issued,tries=5,reset_token=NULL WHERE password_resets.issued<=?',email,hash,now+600000,now,now-60000);
    if (result.rowsAffected && account) {
      try { await deliver(email,code); } catch {
        await q('DELETE FROM password_resets WHERE email=? AND code_hash=?',email,hash);
        // Do not disclose whether the address exists through the response.
        console.error('CivicFix reset email delivery failed. Check provider configuration.');
      }
    }
    return {message:generic};
  }
  if (b.action === 'reset-verify') {
    if (typeof b.otp !== 'string' || !/^\d{6}$/.test(b.otp)) fail(400,'Enter exactly six digits.');
    const token = randomBytes(32).toString('hex'), hash = codeHash(email,b.otp);
    const result = await q('UPDATE password_resets SET reset_token=?,code_hash=NULL,expires=? WHERE email=? AND code_hash=? AND expires>? AND tries>0 AND reset_token IS NULL AND EXISTS (SELECT 1 FROM users WHERE email=?)',digest(token),now+600000,email,hash,now,email);
    if (!result.rowsAffected) {
      await q('UPDATE password_resets SET tries=tries-1 WHERE email=? AND expires>? AND tries>0 AND reset_token IS NULL',email,now);
      fail(400,invalid);
    }
    return {token};
  }
  if (b.action === 'reset-password') {
    if (!validPassword(b.password)) fail(400,'Use at least 8 characters, one capital letter and one special character.');
    if (typeof b.token !== 'string' || !/^[a-f0-9]{64}$/.test(b.token)) fail(400,'Verify your email again.');
    const password = await hashPassword(b.password);
    const tx = await db.transaction('write');
    try {
      const execute = (sql,...args) => tx.execute({sql,args});
      const consumed = await execute('DELETE FROM password_resets WHERE email=? AND reset_token=? AND expires>? RETURNING email',email,digest(b.token),Date.now());
      if (!consumed.rows.length) fail(400,'Reset session expired. Request a new OTP.');
      const changed = await execute('UPDATE users SET password=? WHERE email=? RETURNING id',password,email);
      if (!changed.rows.length) fail(400,'Reset session expired. Request a new OTP.');
      await execute('DELETE FROM sessions WHERE user_id=?',changed.rows[0].id);
      await tx.commit();
    } catch (error) { await tx.rollback(); throw error; } finally { tx.close(); }
    return {message:'Password updated. Sign in with your new password.'};
  }
  fail(400,'Unknown action.');
}
