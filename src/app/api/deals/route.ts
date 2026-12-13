import { NextResponse } from 'next/server';
import { enrichDeals } from '@/lib/ai/enrichDeals';
import { DEFAULT_TTL_MS, getCachedDeals, setCachedDeals } from '@/lib/cache/memoryCache';
import { liveDealProvider } from '@/lib/providers/liveDealProvider';
import { dealSearchSchema } from '@/lib/validation/dealSearch';

/** Fallback or un-enriched results are cached briefly so recovery is quick. */
const DEGRADED_TTL_MS = 10 * 60 * 1000;

interface FieldError {
  field: string;
  message: string;
}

function errorResponse(status: number, error: string, details?: FieldError[]) {
  return NextResponse.json(details ? { error, details } : { error }, { status });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, 'Érvénytelen kérés: a törzs nem érvényes JSON.');
  }

  const parsed = dealSearchSchema.safeParse(body);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
    }));
    return errorResponse(400, 'Hibás keresési adatok.', details);
  }

  const input = parsed.data;

  try {
    const cached = getCachedDeals(input);
    if (cached) {
      return NextResponse.json({
        deals: cached.deals,
        meta: { count: cached.deals.length, cached: true, isLive: cached.isLive },
      });
    }

    const { deals: found, isFallback } = await liveDealProvider.search(input);
    const { deals, ok: enrichedOk } = await enrichDeals(found);
    const isLive = !isFallback;

    setCachedDeals(input, { deals, isLive }, isLive && enrichedOk ? DEFAULT_TTL_MS : DEGRADED_TTL_MS);

    return NextResponse.json({ deals, meta: { count: deals.length, cached: false, isLive } });
  } catch (err) {
    console.error('[api/deals] Keresési hiba:', err);
    return errorResponse(500, 'Hiba történt a keresés közben. Próbáld újra később.');
  }
}
