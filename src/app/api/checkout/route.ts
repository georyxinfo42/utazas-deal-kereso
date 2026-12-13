import { NextResponse } from 'next/server';
import { createItineraryCheckoutSession, getStripeSecretKey } from '@/lib/payments/stripe';
import { checkoutSchema, toFieldErrors } from '@/lib/validation/itinerary';
import type { CheckoutResponse } from '@/types/itinerary';

function resolveAppUrl(request: Request): string {
  return process.env.NEXT_PUBLIC_APP_URL?.trim() || new URL(request.url).origin;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Érvénytelen kérés: a törzs nem érvényes JSON.' }, { status: 400 });
  }

  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Hibás fizetési adatok.', details: toFieldErrors(parsed.error) },
      { status: 400 },
    );
  }

  const secretKey = getStripeSecretKey();
  if (!secretKey) {
    // No payments configured yet: the UI unlocks a free preview.
    return NextResponse.json<CheckoutResponse>({ demoMode: true });
  }

  try {
    const session = await createItineraryCheckoutSession(secretKey, {
      ...parsed.data,
      appUrl: resolveAppUrl(request),
    });
    return NextResponse.json<CheckoutResponse>({ demoMode: false, url: session.url });
  } catch (err) {
    console.error('[api/checkout] Stripe hiba:', err);
    return NextResponse.json(
      { error: 'Nem sikerült elindítani a fizetést. Próbáld újra pár perc múlva.' },
      { status: 502 },
    );
  }
}
