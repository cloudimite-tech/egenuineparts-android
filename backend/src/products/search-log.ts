import { createHash } from 'crypto';
import { and, eq, gte } from 'drizzle-orm';
import { db } from '../db/client';
import { searchLogs } from '../db/schema';

const REPEAT_WINDOW_MS = 10 * 60 * 1000;

/** Normalises a search for reporting: trimmed, lower case, single spaces. */
export function normaliseQuery(q: string) {
  return q.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 120);
}

/**
 * Records a catalogue search for the admin reports. The same search from the
 * same device within 10 minutes counts once (the app re-runs a search when
 * filters change or the list is refreshed). Never throws.
 */
export async function logSearch(rawQuery: string, resultCount: number, ip: string, userAgent: string) {
  try {
    const query = normaliseQuery(rawQuery);
    if (query.length < 2) return;
    const client = createHash('sha256').update(`${ip}|${userAgent}`).digest('hex').slice(0, 24);
    const recent = await db.query.searchLogs.findFirst({
      where: and(eq(searchLogs.client, client), eq(searchLogs.query, query), gte(searchLogs.createdAt, new Date(Date.now() - REPEAT_WINDOW_MS))),
      columns: { id: true },
    });
    if (recent) return;
    await db.insert(searchLogs).values({ query, resultCount, client });
  } catch {
    /* reporting must never break search */
  }
}
