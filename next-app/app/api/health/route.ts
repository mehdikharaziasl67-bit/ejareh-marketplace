import { sql } from 'drizzle-orm';
import { db } from '@shared/db/index.ts';

// Live liveness/readiness probe, ported from GET /api/health in
// src/server/routes/public.ts (?strict=1 -> 503 when DB is unreachable).
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const strict = new URL(req.url).searchParams.get('strict') === '1';
  try {
    await db.execute(sql`SELECT 1`);
    return Response.json({ ok: true, db: 'connected' });
  } catch {
    return Response.json({ ok: !strict, db: 'unreachable' }, { status: strict ? 503 : 200 });
  }
}
