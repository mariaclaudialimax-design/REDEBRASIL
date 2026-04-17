
/**
 * DB Helper for Cloudflare D1 (Pure SQL)
 */

export async function getDB(env) {
  const db = env.DB;
  if (!db) throw new Error("D1 Database binding 'DB' not found.");
  return db;
}

export async function queryAll(db, sql, params = []) {
  const sanitizedParams = params.map(p => p === undefined ? null : p);
  const { results } = await db.prepare(sql).bind(...sanitizedParams).all();
  return results || [];
}

export async function queryOne(db, sql, params = []) {
  const sanitizedParams = params.map(p => p === undefined ? null : p);
  return await db.prepare(sql).bind(...sanitizedParams).first();
}

export async function execute(db, sql, params = []) {
  const sanitizedParams = params.map(p => p === undefined ? null : p);
  return await db.prepare(sql).bind(...sanitizedParams).run();
}

