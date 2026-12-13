import { NextResponse } from 'next/server';
import { generateItinerary, type ItineraryInput } from '@/lib/ai/generateItinerary';
import { getStripeSecretKey, retrieveCheckoutSession } from '@/lib/payments/stripe';
import { itineraryRequestSchema, toFieldErrors } from '@/lib/validation/itinerary';
import type { Itinerary } from '@/types/itinerary';

/** Paid itineraries, keyed by Stripe session, so a reload doesn't pay for a new AI call. */
const paidCache = new Map<string, Itinerary>();
const PAID_CACHE_MAX = 500;

function remember(sessionId: string, itinerary: Itinerary) {
  if (paidCache.size >= PAID_CACHE_MAX) {
    const oldest = paidCache.keys().next().value;
    if (oldest !== undefined) paidCache.delete(oldest);
  }
  paidCache.set(sessionId, itinerary);
}

const error = (status: number, message: string) => NextResponse.json({ error: message }, { status });

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error(400, 'Érvénytelen kérés: a törzs nem érvényes JSON.');
  }

  const parsed = itineraryRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Hibás útiterv-adatok.', details: toFieldErrors(parsed.error) },
      { status: 400 },
    );
  }

  const { sessionId, ...hints } = parsed.data;
  let input: ItineraryInput = hints;

  const secretKey = getStripeSecretKey();
  if (secretKey) {
    if (!sessionId) return error(402, 'Az útiterv megtekintéséhez előbb fizetés szükséges.');

    const cached = paidCache.get(sessionId);
    if (cached) return NextResponse.json({ itinerary: cached, demoMode: false });

    try {
      const session = await retrieveCheckoutSession(secretKey, sessionId);
      if (session.payment_status !== 'paid') {
        return error(402, 'A fizetés még nem zárult le. Ha már fizettél, próbáld újra pár másodperc múlva.');
      }
      const meta = session.metadata ?? {};
      if (meta.dealId && meta.dealId !== hints.dealId) {
        return error(403, 'Ez a fizetés egy másik ajánlathoz tartozik.');
      }
      // The paid session is the source of truth for what was bought.
      const nights = Number(meta.durationNights);
      input = {
        ...hints,
        destinationCity: meta.destinationCity || hints.destinationCity,
        durationNights: Number.isInteger(nights) && nights > 0 ? nights : hints.durationNights,
      };
    } catch (err) {
      console.error('[api/itinerary] Fizetés ellenőrzése sikertelen:', err);
      return error(502, 'Nem sikerült ellenőrizni a fizetést. Próbáld újra később.');
    }
  }

  try {
    const itinerary = await generateItinerary(input);
    if (secretKey && sessionId) remember(sessionId, itinerary);
    return NextResponse.json({ itinerary, demoMode: !secretKey });
  } catch (err) {
    console.error('[api/itinerary] Útiterv-generálási hiba:', err);
    return error(500, 'Hiba történt az útiterv készítése közben.');
  }
}
