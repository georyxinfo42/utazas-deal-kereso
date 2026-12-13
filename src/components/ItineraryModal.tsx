'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BusFront,
  Check,
  Clock,
  Copy,
  Info,
  Loader2,
  Lock,
  Moon,
  PiggyBank,
  Printer,
  Sparkles,
  Utensils,
  X,
} from 'lucide-react';
import type { TravelDeal } from '@/types/deals';
import { ITINERARY_PRICE_HUF, type CheckoutResponse, type Itinerary, type ItineraryRequest } from '@/types/itinerary';
import { formatHuf } from '@/lib/format';

const PENDING_DEAL_KEY = 'keretbarat:pendingItineraryDeal';

/** Remembers the deal across the Stripe redirect, so the modal can reopen on return. */
export function readPendingDeal(): TravelDeal | null {
  try {
    const raw = sessionStorage.getItem(PENDING_DEAL_KEY);
    return raw ? (JSON.parse(raw) as TravelDeal) : null;
  } catch {
    return null;
  }
}

function savePendingDeal(deal: TravelDeal) {
  try {
    sessionStorage.setItem(PENDING_DEAL_KEY, JSON.stringify(deal));
  } catch {
    // Storage unavailable (private mode): the return flow just won't reopen the modal.
  }
}

type Phase = 'offer' | 'checkout' | 'generating' | 'ready' | 'error';

interface ItineraryModalProps {
  deal: TravelDeal;
  /** Stripe session id after a successful checkout return; unlocks immediately. */
  paidSessionId?: string | null;
  onClose: () => void;
}

const VALUE_POINTS = [
  {
    icon: Clock,
    title: 'Órára lebontott napi program',
    text: 'Érkezéstől indulásig, reális időbeosztással és sorrenddel.',
  },
  {
    icon: BusFront,
    title: 'Reptér–belváros legolcsóbb bejutás',
    text: 'Melyik busz vagy vonat, kb. mennyiért, és mikor éri meg a taxi.',
  },
  {
    icon: Utensils,
    title: 'Helyi étterem- és spórolási tippek',
    text: 'Ahol a helyiek esznek, plusz trükkök, amikkel a költőpénz tovább kitart.',
  },
];

async function readError(res: Response, fallback: string): Promise<string> {
  const data: unknown = await res.json().catch(() => null);
  return data && typeof data === 'object' && 'error' in data && typeof data.error === 'string' ? data.error : fallback;
}

export default function ItineraryModal({ deal, paidSessionId, onClose }: ItineraryModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [phase, setPhase] = useState<Phase>(paidSessionId ? 'generating' : 'offer');
  const [error, setError] = useState<string | null>(null);
  const [itinerary, setItinerary] = useState<Itinerary | null>(null);
  const [demoMode, setDemoMode] = useState(false);
  const [copied, setCopied] = useState(false);

  const close = useCallback(() => dialogRef.current?.close(), []);

  const generate = useCallback(
    async (sessionId?: string) => {
      setPhase('generating');
      setError(null);
      const payload: ItineraryRequest = {
        dealId: deal.id,
        destinationCity: deal.destinationCity,
        destinationCountry: deal.destinationCountry,
        airportCode: deal.airportCode,
        durationNights: deal.durationNights,
        dailySpendTotalHuf: deal.dailySpendTotalHuf,
        transferNote: deal.transferNote,
        tags: deal.tags,
        sessionId,
      };
      try {
        const res = await fetch('/api/itinerary', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error(await readError(res, 'Nem sikerült elkészíteni az útitervet.'));
        const data = (await res.json()) as { itinerary: Itinerary; demoMode: boolean };
        setItinerary(data.itinerary);
        setDemoMode(data.demoMode);
        setPhase('ready');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Nem sikerült elkészíteni az útitervet.');
        setPhase('error');
      }
    },
    [deal],
  );

  // Open as a native modal (focus trap + Esc) and lock page scroll.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => {
      root.style.overflow = previous;
    };
  }, []);

  // Ref guard: Strict Mode re-runs effects, and each run would be a paid AI call.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!paidSessionId || autoStarted.current) return;
    autoStarted.current = true;
    void generate(paidSessionId);
  }, [paidSessionId, generate]);

  async function handleUnlock() {
    setPhase('checkout');
    setError(null);
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dealId: deal.id,
          destinationCity: deal.destinationCity,
          durationNights: deal.durationNights,
        }),
      });
      if (!res.ok) throw new Error(await readError(res, 'Nem sikerült elindítani a fizetést.'));
      const data = (await res.json()) as CheckoutResponse;
      if (data.demoMode) {
        await generate();
        return;
      }
      savePendingDeal(deal);
      window.location.assign(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nem sikerült elindítani a fizetést.');
      setPhase('offer');
    }
  }

  async function handleCopy() {
    if (!itinerary) return;
    try {
      await navigator.clipboard.writeText(itineraryToText(itinerary));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('A vágólapra másolás nem sikerült – próbáld a nyomtatást.');
    }
  }

  function handlePrint() {
    if (itinerary) printItinerary(itinerary);
  }

  const totalDays = deal.durationNights + 1;
  const sharePct = (ITINERARY_PRICE_HUF / Math.max(1, deal.totalEstimatedHuf)) * 100;

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      aria-labelledby="itinerary-title"
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-hidden rounded-3xl bg-white p-0 text-slate-900 shadow-[0_32px_80px_-24px_rgba(15,23,42,0.45)] backdrop:bg-slate-900/50 backdrop:backdrop-blur-sm"
    >
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
        {/* Header */}
        <header className="relative shrink-0 overflow-hidden bg-slate-900 px-6 pb-6 pt-5 text-white sm:px-8">
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-24 size-64 rounded-full bg-emerald-500/25 blur-3xl" />
          <div className="relative flex items-start justify-between gap-4">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-300 ring-1 ring-emerald-400/20">
              <Sparkles className="size-3.5" aria-hidden />
              Részletes útiterv
            </p>
            <button
              type="button"
              onClick={close}
              className="-mr-2 -mt-1 grid size-9 place-items-center rounded-full text-slate-400 transition hover:bg-white/10 hover:text-white"
              aria-label="Bezárás"
            >
              <X className="size-5" />
            </button>
          </div>
          <h2 id="itinerary-title" className="relative mt-4 text-2xl font-semibold tracking-tight sm:text-3xl">
            {deal.destinationCity}
            <span className="font-normal text-slate-400">, {deal.destinationCountry}</span>
          </h2>
          <dl className="relative mt-4 flex flex-wrap gap-2 text-xs">
            <div className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5">
              <Moon className="size-3.5 text-slate-300" aria-hidden />
              <dt className="sr-only">Időtartam</dt>
              <dd className="font-medium">
                {deal.durationNights} éjszaka · {totalDays} nap
              </dd>
            </div>
            <div className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5">
              <dt className="text-slate-300">Teljes becsült ár:</dt>
              <dd className="font-semibold tabular-nums">{formatHuf(deal.totalEstimatedHuf)}</dd>
            </div>
            <div className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5">
              <dt className="text-slate-300">Költőpénz:</dt>
              <dd className="font-semibold tabular-nums">{formatHuf(deal.dailySpendTotalHuf)}</dd>
            </div>
          </dl>
        </header>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6 sm:px-8">
          {(phase === 'offer' || phase === 'checkout') && (
            <OfferView
              sharePct={sharePct}
              loading={phase === 'checkout'}
              error={error}
              onUnlock={() => void handleUnlock()}
            />
          )}
          {phase === 'generating' && <GeneratingView city={deal.destinationCity} />}
          {phase === 'error' && (
            <div className="flex flex-col items-center py-10 text-center">
              <p className="max-w-sm text-sm leading-relaxed text-slate-600">{error}</p>
              <button
                type="button"
                onClick={() => void generate(paidSessionId ?? undefined)}
                className="mt-5 rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
              >
                Újrapróbálom
              </button>
            </div>
          )}
          {phase === 'ready' && itinerary && <ItineraryView itinerary={itinerary} demoMode={demoMode} />}
        </div>

        {phase === 'ready' && itinerary && (
          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4 sm:px-8">
            <p className="text-xs text-slate-500">{error ?? 'Mentsd el, hogy offline is kéznél legyen.'}</p>
            <div className="inline-flex overflow-hidden rounded-full border border-slate-300 bg-white text-sm font-semibold text-slate-700" role="group" aria-label="Másolás / Nyomtatás">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="flex items-center gap-1.5 px-4 py-2 transition hover:bg-slate-100"
              >
                {copied ? <Check className="size-4 text-emerald-600" aria-hidden /> : <Copy className="size-4" aria-hidden />}
                {copied ? 'Másolva' : 'Másolás'}
              </button>
              <span className="w-px bg-slate-300" aria-hidden />
              <button type="button" onClick={handlePrint} className="flex items-center gap-1.5 px-4 py-2 transition hover:bg-slate-100">
                <Printer className="size-4" aria-hidden />
                Nyomtatás
              </button>
            </div>
          </footer>
        )}
      </div>
    </dialog>
  );
}

function OfferView({
  sharePct,
  loading,
  error,
  onUnlock,
}: {
  sharePct: number;
  loading: boolean;
  error: string | null;
  onUnlock: () => void;
}) {
  return (
    <div>
      <p className="text-base leading-relaxed text-slate-600">
        A repjegy és a szállás megvan – most jön a nehezebb rész. Kész, helyre szabott tervet kapsz, hogy
        ne a telefonon keresgélj a helyszínen.
      </p>

      <ul className="mt-6 space-y-4">
        {VALUE_POINTS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex gap-3.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-teal-50 text-teal-700 ring-1 ring-teal-600/10">
              <Icon className="size-5" aria-hidden />
            </span>
            <div>
              <p className="font-semibold text-slate-900">{title}</p>
              <p className="mt-0.5 text-sm leading-relaxed text-slate-500">{text}</p>
            </div>
          </li>
        ))}
      </ul>

      <p className="mt-6 flex gap-2 rounded-2xl bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-600">
        <Info className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden />
        <span>
          Az útiterv a teljes útköltség kb.{' '}
          <strong className="font-semibold text-slate-900">
            {sharePct.toLocaleString('hu-HU', { maximumFractionDigits: 1 })}%-a
          </strong>
          {' '}– egyetlen elkerült reptéri taxi többet spórol.
        </span>
      </p>

      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700 ring-1 ring-red-600/15">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={onUnlock}
        disabled={loading}
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3.5 text-base font-semibold text-slate-950 shadow-[0_8px_24px_-8px_rgba(16,185,129,0.6)] transition hover:bg-emerald-400 disabled:cursor-wait disabled:opacity-70"
      >
        {loading ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Lock className="size-4" aria-hidden />}
        {loading ? 'Fizetés indítása…' : `Útiterv feloldása (${formatHuf(ITINERARY_PRICE_HUF)})`}
      </button>
      <p className="mt-3 text-center text-xs text-slate-400">
        Egyszeri díj, nincs előfizetés. Biztonságos kártyás fizetés a Stripe-on keresztül.
      </p>
    </div>
  );
}

function GeneratingView({ city }: { city: string }) {
  return (
    <div aria-live="polite" aria-busy="true">
      <p className="flex items-center gap-2 text-sm font-medium text-slate-600">
        <Loader2 className="size-4 animate-spin text-teal-600" aria-hidden />
        Készül az útiterved: {city}. Ez akár fél percig is tarthat.
      </p>
      <div className="mt-6 animate-pulse space-y-5" aria-hidden>
        <div className="h-16 rounded-2xl bg-slate-100" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-2.5">
            <div className="h-5 w-40 rounded bg-slate-200" />
            <div className="h-4 w-full rounded bg-slate-100" />
            <div className="h-4 w-5/6 rounded bg-slate-100" />
            <div className="h-4 w-4/6 rounded bg-slate-100" />
          </div>
        ))}
      </div>
    </div>
  );
}

function ItineraryView({ itinerary, demoMode }: { itinerary: Itinerary; demoMode: boolean }) {
  return (
    <div className="space-y-7">
      {demoMode && (
        <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800 ring-1 ring-amber-600/15">
          Demó mód: a fizetés még nincs bekapcsolva, ezért ingyenes előnézetet látsz.
        </p>
      )}

      <div>
        <p className="text-base leading-relaxed text-slate-700">{itinerary.summary}</p>
        <p className="mt-2 text-xs text-slate-400">
          {itinerary.source === 'ai' ? 'AI által, erre az útra készítve' : 'Általános sablon alapján – ellenőrizd a helyi részleteket'}
        </p>
      </div>

      <section className="rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50/60 p-4 ring-1 ring-emerald-600/10">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <BusFront className="size-4 text-teal-700" aria-hidden />
          Reptér → belváros
        </h3>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{itinerary.airportTransfer}</p>
      </section>

      <ol className="space-y-6">
        {itinerary.days.map((day) => (
          <li key={day.day}>
            <h3 className="flex items-baseline gap-2.5">
              <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                {day.day}. nap
              </span>
              <span className="font-semibold text-slate-900">{day.title}</span>
            </h3>
            <ul className="mt-3 space-y-3 border-l-2 border-slate-100 pl-4">
              {day.slots.map((slot, i) => (
                <li key={i} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3 text-sm sm:grid-cols-[5.5rem_minmax(0,1fr)]">
                  <span className="pt-px font-mono text-xs font-semibold text-teal-700">{slot.time}</span>
                  <div>
                    <p className="leading-relaxed text-slate-800">{slot.activity}</p>
                    {slot.tip && <p className="mt-1 text-xs leading-relaxed text-slate-500">Tipp: {slot.tip}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>

      <div className="grid gap-4 sm:grid-cols-2">
        <TipList icon={Utensils} title="Hol egyél" items={itinerary.foodTips} />
        <TipList icon={PiggyBank} title="Spórolási tippek" items={itinerary.savingTips} />
      </div>
    </div>
  );
}

function TipList({ icon: Icon, title, items }: { icon: typeof Utensils; title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <section className="rounded-2xl border border-slate-200 p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
        <Icon className="size-4 text-teal-700" aria-hidden />
        {title}
      </h3>
      <ul className="mt-2.5 space-y-2 text-sm leading-relaxed text-slate-600">
        {items.map((item, i) => (
          <li key={i} className="flex gap-2">
            <span className="mt-2 size-1.5 shrink-0 rounded-full bg-emerald-400" aria-hidden />
            {item}
          </li>
        ))}
      </ul>
    </section>
  );
}

function itineraryToText(it: Itinerary): string {
  const lines = [
    `${it.destinationCity} – ${it.durationNights} éjszakás útiterv`,
    '',
    it.summary,
    '',
    'REPTÉR → BELVÁROS',
    it.airportTransfer,
  ];
  for (const day of it.days) {
    lines.push('', `${day.day}. NAP – ${day.title}`);
    for (const slot of day.slots) {
      lines.push(`${slot.time}  ${slot.activity}`);
      if (slot.tip) lines.push(`        Tipp: ${slot.tip}`);
    }
  }
  if (it.foodTips.length) lines.push('', 'HOL EGYÉL', ...it.foodTips.map((t) => `• ${t}`));
  if (it.savingTips.length) lines.push('', 'SPÓROLÁSI TIPPEK', ...it.savingTips.map((t) => `• ${t}`));
  return lines.join('\n');
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

function printItinerary(it: Itinerary) {
  const win = window.open('', '_blank', 'width=800,height=900');
  if (!win) return;
  const days = it.days
    .map(
      (d) => `<h2>${d.day}. nap – ${escapeHtml(d.title)}</h2><table>${d.slots
        .map(
          (s) =>
            `<tr><td class="t">${escapeHtml(s.time)}</td><td>${escapeHtml(s.activity)}${
              s.tip ? `<div class="tip">Tipp: ${escapeHtml(s.tip)}</div>` : ''
            }</td></tr>`,
        )
        .join('')}</table>`,
    )
    .join('');
  const list = (title: string, items: string[]) =>
    items.length ? `<h2>${title}</h2><ul>${items.map((i) => `<li>${escapeHtml(i)}</li>`).join('')}</ul>` : '';
  const title = `${escapeHtml(it.destinationCity)} – ${it.durationNights} éjszakás útiterv`;

  win.document.write(`<!DOCTYPE html><html lang="hu"><head><meta charset="utf-8"><title>${title}</title>
<style>
body{font:14px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;color:#0f172a;max-width:720px;margin:32px auto;padding:0 24px}
h1{font-size:24px;margin:0 0 8px}h2{font-size:16px;margin:24px 0 8px;break-after:avoid}
table{width:100%;border-collapse:collapse}td{padding:4px 0;vertical-align:top}
td.t{width:96px;font:600 12px ui-monospace,monospace;color:#0f766e}
.tip{font-size:12px;color:#64748b}.box{background:#f0fdfa;border-radius:12px;padding:12px 16px}
li{margin:4px 0}
</style></head><body>
<h1>${title}</h1><p>${escapeHtml(it.summary)}</p>
<div class="box"><strong>Reptér → belváros</strong><br>${escapeHtml(it.airportTransfer)}</div>
${days}${list('Hol egyél', it.foodTips)}${list('Spórolási tippek', it.savingTips)}
</body></html>`);
  win.document.close();
  win.focus();
  win.print();
}
