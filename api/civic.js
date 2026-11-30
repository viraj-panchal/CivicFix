import { passwordReset } from '../server/password-reset.js';
import { randomBytes, randomInt } from 'node:crypto';
import { ADMIN_EMAIL, database, digest, hashPassword, matches } from '../server/db.js';

const statuses = ['Pending', 'In Progress', 'Resolved'];
const categories = ['Roads', 'Electricity', 'Sanitation', 'Water Supply'];
function fail(status, message) { throw Object.assign(Error(message), { status }); }
function field(value, max, label) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) fail(400, 'Check ' + label + '.');
  return value.trim();
}
async function bodyOf(req) {
  if (!req.headers['content-type']?.startsWith('application/json')) fail(415, 'Send JSON.');
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1550000) fail(413, 'Choose a photo under 1 MB.');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString());
}
export default async function handler(req, res) {
  const send = (status, data) => { res.statusCode = status; res.end(JSON.stringify(data)); };
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  try {
    const db = await database();
    const query = (sql, ...args) => db.execute({ sql, args });
    const raw = /(?:^|;\s*)civic_session=([a-f0-9]{64})(?=;|$)/.exec(req.headers.cookie || '')?.[1] || '';
    const user = raw && (await query('SELECT u.id,u.name,u.email,u.admin FROM users u JOIN sessions s ON u.id=s.user_id WHERE s.token=? AND s.expires>?', digest(raw), Date.now())).rows[0];
    const cookie = (value, age) => res.setHeader('Set-Cookie', 'civic_session=' + value + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + age + (process.env.VERCEL || process.env.NODE_ENV === 'production' ? '; Secure' : ''));
    if (req.method === 'GET') {
      const photoId = new URL(req.url, 'http://localhost').searchParams.get('photo');
      if (photoId) {
        if (!user) fail(401, 'Sign in first.');
        const photo = (await query('SELECT image FROM reports WHERE id=? AND (owner=? OR ?=1)', photoId,user.id,user.admin)).rows[0]?.image;
        if (!photo) fail(404, 'Photo unavailable.');
        const [prefix, data] = photo.split(',');
        res.setHeader('Content-Type', prefix.slice(5,-7));
        res.setHeader('X-Content-Type-Options','nosniff');
        return res.end(Buffer.from(data,'base64'));
      }
      const reports = user ? (await query('SELECT r.id,r.title,r.location,r.category,r.description,r.status,r.created,r.rating,r.feedback,r.feedbackDate,r.image IS NOT NULL AS hasImage,u.name AS userName,u.email AS userEmail FROM reports r JOIN users u ON r.owner=u.id WHERE r.owner=? OR ?=1 ORDER BY r.created DESC,r.rowid DESC', user.id,user.admin)).rows : [];
      return send(200,{user:user || null,reports});
    }
    if (req.method !== 'POST') fail(405, 'Unsupported method.');
    const b = await bodyOf(req);
    if (!b || typeof b !== 'object') fail(400,'Invalid request.');
    if (['reset-send','reset-verify','reset-password'].includes(b.action)) {
      return send(200,await passwordReset(db,b,req));
    }
    if (['register', 'login', 'admin-login'].includes(b.action)) {
      const email = field(b.email,254,'your email address').toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400,'Enter a valid email address.');
      if (typeof b.password !== 'string' || !b.password.length || b.password.length > 256) fail(400,'Check your password.');
      const now = Date.now();
      const key = digest(b.action + ':' + email);
      await query('DELETE FROM attempts WHERE expires<=?', now);
      const limit = await query('INSERT INTO attempts VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits', key, now+900000);
      if (limit.rows[0].hits > 15) fail(429,'Too many attempts. Try again in 15 minutes.');
      let id;
      if (b.action === 'register') {
        if (email === ADMIN_EMAIL) fail(409, 'This email is reserved for staff sign-in.');
        const name = field(b.name,100,'your name');
        if (b.password.length < 8 || !/[A-Z]/.test(b.password) || !/[^a-zA-Z0-9\s]/.test(b.password)) fail(400,'Password must contain at least 8 characters, one capital letter and one special character.');
        const created = await query('INSERT INTO users(name,email,password) VALUES (?,?,?) ON CONFLICT(email) DO NOTHING RETURNING id', name,email,await hashPassword(b.password));
        if (!created.rows.length) fail(409,'This email is already registered. Try signing in.');
        id = created.rows[0].id;
      } else {
        const account = (await query('SELECT id,password,admin FROM users WHERE email=?',email)).rows[0];
        if (!account || Boolean(account.admin) !== (b.action === 'admin-login') || !await matches(b.password,account.password)) fail(401,'Email or password is incorrect.');
        id = account.id;
      }
      const token = randomBytes(32).toString('hex');
      await query('DELETE FROM sessions WHERE expires<=? OR token=?',now,digest(raw));
      await query('INSERT INTO sessions VALUES (?,?,?)',digest(token),id,now+604800000);
      cookie(token,604800);
    } else if (b.action === 'logout') {
      await query('DELETE FROM sessions WHERE token=?',digest(raw));
      cookie('',0);
    } else {
      if (!user) fail(401,'Sign in to continue.');
      if (b.action === 'report') {
        if (user.admin) fail(403, 'Citizen access required.');
        if (!categories.includes(b.category)) fail(400,'Choose a category.');
        const image = b.image ?? null;
        if (image !== null && (typeof image !== 'string' || image.length > 1400000 || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(image))) fail(400,'Choose a JPG, PNG or WebP under 1 MB.');
        const title = field(b.title, 120, 'the title');
        const location = field(b.location, 200, 'the location');
        const description = field(b.description, 2000, 'the description');
        for (let attempt = 0; attempt < 8; attempt++) {
          const id = 'CF-' + randomInt(10000000, 100000000);
          const result = await query(
            'INSERT INTO reports(id,owner,title,category,location,description,image) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING',
            id, user.id, title, b.category, location, description, image
          );
          if (result.rowsAffected) return send(201, { id });
        }
        fail(503, 'Could not assign a complaint ID. Please try again.');
      } else if (b.action === 'feedback') {
        if (user.admin) fail(403, 'Citizen access required.');
        if (![1,2,3,4,5].includes(b.rating)) fail(400,'Choose a rating.');
        const change = await query("UPDATE reports SET rating=?, feedback=?, feedbackDate=CURRENT_TIMESTAMP WHERE id=? AND owner=? AND status='Resolved' AND rating IS NULL",b.rating,field(b.feedback,1000,'your feedback'),String(b.id),user.id);
        if (!change.rowsAffected) fail(409,'Feedback is available once for your resolved reports.');
      } else if (b.action === 'status' || b.action === 'delete') {
        if (b.action === 'status' && !user.admin) fail(403,'Staff access required.');
        if (b.action === 'status' && !statuses.includes(b.status)) fail(400,'Choose a valid status.');
        const change = b.action === 'delete' ? await query('DELETE FROM reports WHERE id=? AND (owner=? OR ?=1)',String(b.id),user.id,user.admin) : await query('UPDATE reports SET status=? WHERE id=?',b.status,String(b.id));
        if (!change.rowsAffected) fail(404,'Report no longer exists.');
      } else fail(400,'Unknown action.');
    }
    send(200,{ok:true});
  } catch (error) {
    if (!error.status && !(error instanceof SyntaxError)) console.error('CivicFix request failed:', error.code || error.name);
    send(error.status || (error instanceof SyntaxError ? 400 : 500), {error:error.status ? error.message : 'Could not complete the request. Please try again.'});
  }
}
