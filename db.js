import pg from 'pg';
import { betterAuth } from 'better-auth';

pg.types.setTypeParser(20, Number); // bigint paise: far below the largest exact number
if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL. See docs/guide.md.');
if (!(process.env.BETTER_AUTH_SECRET?.length >= 32)) throw new Error('Set BETTER_AUTH_SECRET to at least 32 random letters. See docs/guide.md.');
export const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
db.on('error', e => console.error('Database connection lost:', e.message));

export const auth = betterAuth({
  database: db,
  baseURL: process.env.APP_URL || process.env.RENDER_EXTERNAL_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 10 },
  session: { expiresIn: 60 * 60 * 24 * 60, updateAge: 60 * 60 * 24 },
  rateLimit: { enabled: process.env.NODE_ENV != 'test', storage: 'database', customRules: { '/sign-in/email': { window: 60, max: 5 } } },
  telemetry: { enabled: false },
});

export async function tx(f) {
  const c = await db.connect();
  try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; }
  catch (e) { await c.query('rollback').catch(() => {}); throw e; }
  finally { c.release(); }
}
