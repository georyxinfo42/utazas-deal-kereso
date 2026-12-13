import { ArrowRight, ArrowUpRight, BedDouble, BusFront, CircleCheck, Moon, NotebookPen, Plane, Sparkles, TriangleAlert } from 'lucide-react';
import type { TravelDeal } from '@/types/deals';
import { ITINERARY_PRICE_HUF } from '@/types/itinerary';
import { buildAffiliateUrl } from '@/lib/affiliate/buildAffiliateUrl';
import { formatHuf } from '@/lib/format';

interface DealCardProps {
  deal: TravelDeal;
  budgetHuf: number;
  onRequestItinerary: (deal: TravelDeal) => void;
}

export default function DealCard({ deal, budgetHuf, onRequestItinerary }: DealCardProps) {
  const diff = budgetHuf - deal.totalEstimatedHuf;
  const withinBudget = diff >= 0;

  const segments = [
    { key: 'flight', label: 'Repjegy', amount: deal.flightPriceHuf, color: 'bg-slate-900' },
    { key: 'stay', label: 'Szállás', amount: deal.stayTotalHuf, color: 'bg-teal-500' },
    { key: 'spend', label: 'Helyi költés', amount: deal.dailySpendTotalHuf, color: 'bg-emerald-300' },
  ];
  const total = deal.totalEstimatedHuf || 1;

  const flightUrl = buildAffiliateUrl({
    kind: 'flight',
    origin: deal.origin,
    airportCode: deal.airportCode,
    durationNights: deal.durationNights,
  });
  const stayUrl = buildAffiliateUrl({
    kind: 'stay',
    destinationCity: deal.destinationCity,
    destinationCountry: deal.destinationCountry,
    durationNights: deal.durationNights,
  });

  return (
    <article className="group flex flex-col rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:-translate-y-0.5 hover:shadow-[0_16px_40px_-16px_rgba(15,23,42,0.25)] sm:p-6">
      {/* Route */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 font-mono text-xs font-semibold">
          <span className="rounded-md border border-slate-200 px-1.5 py-0.5 text-slate-500">{deal.origin}</span>
          <ArrowRight className="size-3.5 text-slate-300" aria-hidden />
          <span className="rounded-md bg-slate-900 px-1.5 py-0.5 text-white">{deal.airportCode}</span>
        </div>
        <span className="flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
          <Moon className="size-3" aria-hidden />
          {deal.durationNights} éjszaka
        </span>
      </div>

      <div className="mt-4">
        <h3 className="text-2xl font-semibold tracking-tight text-slate-900">{deal.destinationCity}</h3>
        <p className="text-sm text-slate-500">{deal.destinationCountry}</p>
      </div>

      {/* Price + status */}
      <div className="mt-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Teljes becsült ár</p>
          <p className="text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatHuf(deal.totalEstimatedHuf)}
          </p>
        </div>
        {withinBudget ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/15">
            <CircleCheck className="size-3.5" aria-hidden />
            {formatHuf(diff)}-tal kereten belül
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-600/15">
            <TriangleAlert className="size-3.5" aria-hidden />
            {formatHuf(-diff)}-tal keret felett (alternatíva)
          </span>
        )}
      </div>

      {/* Breakdown */}
      <div className="mt-5">
        <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" role="img" aria-label="Költségmegoszlás">
          {segments.map((s) => (
            <div key={s.key} className={s.color} style={{ width: `${(s.amount / total) * 100}%` }} />
          ))}
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-2">
          {segments.map((s) => (
            <div key={s.key}>
              <dt className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <span className={`size-2 rounded-full ${s.color}`} aria-hidden />
                {s.label}
              </dt>
              <dd className="mt-0.5 text-sm font-semibold text-slate-800 tabular-nums">{formatHuf(s.amount)}</dd>
            </div>
          ))}
        </dl>
      </div>

      {/* AI insight */}
      <div className="mt-5 flex gap-2.5 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50/60 p-3.5 ring-1 ring-emerald-600/10">
        <Sparkles className="mt-0.5 size-4 shrink-0 text-teal-600" aria-hidden />
        <p className="text-sm leading-relaxed text-slate-700">{deal.aiHighlightHu}</p>
      </div>

      {deal.transferNote && (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-500">
          <BusFront className="mt-px size-3.5 shrink-0 text-slate-400" aria-hidden />
          {deal.transferNote}
        </p>
      )}

      <div className="mt-auto space-y-2.5 pt-5">
        <a
          href={flightUrl}
          target="_blank"
          rel="noopener noreferrer sponsored"
          className="flex items-center justify-center gap-1.5 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
        >
          <Plane className="size-4" aria-hidden />
          Repjegy megnézése
          <ArrowUpRight className="size-4 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
        </a>
        <button
          type="button"
          onClick={() => onRequestItinerary(deal)}
          className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-teal-600/20 bg-teal-50/60 px-4 py-2.5 text-sm font-semibold text-teal-800 transition hover:border-teal-600/40 hover:bg-teal-50"
        >
          <NotebookPen className="size-4" aria-hidden />
          Részletes útiterv kérése
          <span className="text-teal-600/70" aria-hidden>•</span>
          <span className="tabular-nums">{formatHuf(ITINERARY_PRICE_HUF)}</span>
        </button>
        <a
          href={stayUrl}
          target="_blank"
          rel="noopener noreferrer sponsored"
          className="flex items-center justify-center gap-1 pt-0.5 text-xs font-medium text-slate-500 underline-offset-4 transition hover:text-slate-900 hover:underline"
        >
          <BedDouble className="size-3.5" aria-hidden />
          Szállás árak
          <ArrowUpRight className="size-3" aria-hidden />
        </a>
      </div>
    </article>
  );
}

export function DealCardSkeleton() {
  return (
    <div className="animate-pulse rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6" aria-hidden>
      <div className="flex justify-between">
        <div className="h-5 w-24 rounded-md bg-slate-100" />
        <div className="h-5 w-20 rounded-full bg-slate-100" />
      </div>
      <div className="mt-5 h-7 w-36 rounded-lg bg-slate-200" />
      <div className="mt-2 h-4 w-24 rounded bg-slate-100" />
      <div className="mt-6 h-8 w-44 rounded-lg bg-slate-200" />
      <div className="mt-6 h-2 rounded-full bg-slate-100" />
      <div className="mt-3 grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-8 rounded bg-slate-100" />
        ))}
      </div>
      <div className="mt-5 h-16 rounded-2xl bg-slate-100" />
      <div className="mt-5 h-11 rounded-2xl bg-slate-200" />
      <div className="mt-2.5 h-10 rounded-2xl bg-slate-100" />
    </div>
  );
}
