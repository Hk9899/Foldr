// Makes the tables, and the owner's login. Run it again with a new OWNER_PASSWORD to change the password.
import { readFile } from 'node:fs/promises';
import { getMigrations } from 'better-auth/db/migration';
import { auth, db } from './db.js';

export async function setup(email, password) {
  await (await getMigrations(auth.options)).runMigrations();
  await db.query(await readFile(new URL('schema.sql', import.meta.url), 'utf8'));
  if (!email && !password) return;
  if (!/^\S+@\S+\.\S+$/.test(email ?? '')) throw new Error('OWNER_EMAIL is not an email address.');
  if (!(password?.length >= 10)) throw new Error('OWNER_PASSWORD needs at least 10 characters.');
  const { internalAdapter: a, password: p } = await auth.$context;
  const found = await a.findUserByEmail(email.toLowerCase(), { includeAccounts: true }), old = found?.accounts.find(x => x.providerId == 'credential')?.password;
  if (old && await p.verify({ hash: old, password })) return; // same password: every phone stays logged in
  const hash = await p.hash(password);
  if (found) {
    await a.updatePassword(found.user.id, hash);
    await a.deleteUserSessions(found.user.id); // log out every phone
  } else {
    const { rows } = await db.query('select count(*)::int n from "user"');
    if (rows[0].n) throw new Error('This shop already has an owner with another email.');
    const user = await a.createUser({ email: email.toLowerCase(), name: 'Owner', emailVerified: true });
    await a.linkAccount({ userId: user.id, providerId: 'credential', accountId: user.id, password: hash });
  }
}
if (import.meta.filename == process.argv[1]) {
  await setup(process.env.OWNER_EMAIL, process.env.OWNER_PASSWORD);
  console.log('Database is ready.' + (process.env.OWNER_EMAIL ? ' The owner can log in.' : ''));
  await db.end();
}
