'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Compass, RotateCcw, SearchX, ShieldCheck } from 'lucide-react';
import SearchForm from '@/components/SearchForm';
import DealCard, { DealCardSkeleton } from '@/components/DealCard';
import ItineraryModal, { readPendingDeal } from '@/components/ItineraryModal';
import type { DealSearchInput, TravelDeal } from '@/types/deals';
import { DURATION_LABELS, ORIGIN_LABELS, REGION_LABELS, formatHuf } from '@/lib/format';

type SortKey = 'recommended' | 'cheapest' | 'savings';

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'recommended', label: 'Ajánlott' },
  { value: 'cheapest', label: 'Legolcsóbb elöl' },
  { value: 'savings', label: 'Legnagyobb megtakarítás' },
];

const DEFAULT_SEARCH: DealSearchInput = {
  budgetHuf: 180_000,
  origin: 'BUD',
  region: 'anywhere',
  duration: 'weekend',
};

interface DealsResponse {
  deals: TravelDeal[];
  meta: { count: number; cached: boolean; isLive: boolean };
}

export default function Home() {
  const [deals, setDeals] = useState<TravelDeal[]>([]);
  const [lastSearch, setLastSearch] = useState<DealSearchInput>(DEFAULT_SEARCH);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<SortKey>('recommended');
  const abortRef = useRef<AbortController | null>(null);
  const [itinerary, setItinerary] = useState<{ deal: TravelDeal; paidSessionId: string | null } | null>(null);

  // Returning from Stripe Checkout: reopen the modal for the paid deal.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get('checkout');
    if (!status) return;

    const pending = readPendingDeal();
    const sessionId = params.get('session_id');
    params.delete('checkout');
    params.delete('session_id');
    const query = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}`);

    if (pending) {
      // One-time read of URL + sessionStorage on mount; can't run during SSR.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setItinerary({ deal: pending, paidSessionId: status === 'success' && sessionId ? sessionId : null });
    }
  }, []);

  const openItinerary = useCallback((deal: TravelDeal) => setItinerary({ deal, paidSessionId: null }), []);
  const closeItinerary = useCallback(() => setItinerary(null), []);

  const runSearch = useCallback(async (input: DealSearchInput) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);
    setLastSearch(input);

    try {
      const res = await fetch('/api/deals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
        signal: controller.signal,
      });
      const data: unknown = await res.json();
      if (!res.ok) {
        const message =
          data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
            ? data.error
            : 'Hiba történt a keresés közben.';
        throw new Error(message);
      }
      setDeals((data as DealsResponse).deals);
    } catch (err) {
      if (controller.signal.aborted) return;
      setDeals([]);
      setError(err instanceof Error ? err.message : 'Hiba történt a keresés közben.');
    } finally {
      if (abortRef.current === controller) setLoading(false);
    }
  }, []);

  // Initial search so visitors see live results immediately.
  useEffect(() => {
    void runSearch(DEFAULT_SEARCH);
    return () => abortRef.current?.abort();
  }, [runSearch]);

  const sortedDeals = useMemo(() => {
    if (sort === 'recommended') return deals;
    const list = [...deals];
    if (sort === 'cheapest') {
      list.sort((a, b) => a.totalEstimatedHuf - b.totalEstimatedHuf);
    } else {
      // Within-budget deals first, then by remaining budget (largest first).
      list.sort(
        (a, b) =>
          Number(Boolean(a.overBudget)) - Number(Boolean(b.overBudget)) ||
          lastSearch.budgetHuf - b.totalEstimatedHuf - (lastSearch.budgetHuf - a.totalEstimatedHuf),
      );
    }
    return list;
  }, [deals, sort, lastSearch.budgetHuf]);

  const withinCount = deals.filter((d) => !d.overBudget).length;

  return (
    <div className="flex min-h-screen flex-col">
      {/* Hero */}
      <header className="relative overflow-hidden bg-slate-900 text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-32 right-[-10%] size-[28rem] rounded-full bg-emerald-500/20 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute bottom-[-40%] left-[-10%] size-[24rem] rounded-full bg-teal-400/10 blur-3xl"
        />
        <div className="relative mx-auto max-w-6xl px-5 pb-24 pt-8 sm:px-8 sm:pb-28 sm:pt-10">
          <nav className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-semibold tracking-tight">
              <span className="grid size-7 place-items-center rounded-lg bg-emerald-400 text-slate-900">
                <Compass className="size-4" aria-hidden />
              </span>
              Keretbarát
            </span>
            <span className="rounded-full border border-white/15 px-3 py-1 text-xs font-medium text-slate-300">
              Demó verzió
            </span>
          </nav>

          <div className="mt-12 max-w-2xl sm:mt-16">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-400/20">
              <ShieldCheck className="size-3.5" aria-hidden />
              Teljes útiköltség, rejtett tételek nélkül
            </p>
            <h1 className="mt-5 text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
              Egy ár. <span className="text-emerald-400">Minden benne.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              Repjegy + szállás + helyi költés egyben. Csak olyan utakat mutatunk, amelyek tényleg
              beleférnek a keretedbe.
            </p>
          </div>
        </div>
      </header>

      <main className="relative mx-auto -mt-16 w-full max-w-6xl flex-1 px-4 pb-16 sm:px-8">
        <div className="grid gap-8 lg:grid-cols-[380px_minmax(0,1fr)] lg:items-start">
          <aside className="lg:sticky lg:top-6">
            <SearchForm initialValue={DEFAULT_SEARCH} loading={loading} onSearch={runSearch} />
          </aside>

          <section aria-live="polite" aria-busy={loading} className="lg:pt-20">
            {/* Results header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-xl font-semibold tracking-tight text-slate-900">
                  {loading ? 'Dealek keresése…' : `${deals.length} ajánlat`}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {ORIGIN_LABELS[lastSearch.origin]} · {REGION_LABELS[lastSearch.region]} ·{' '}
                  {DURATION_LABELS[lastSearch.duration]} · max. {formatHuf(lastSearch.budgetHuf)}
                  {!loading && deals.length > 0 && (
                    <span className="text-emerald-600"> · {withinCount} kereten belül</span>
                  )}
                </p>
              </div>
              <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0 sm:pb-0">
                {SORT_OPTIONS.map((option) => {
                  const active = sort === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setSort(option.value)}
                      aria-pressed={active}
                      className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'bg-slate-900 text-white'
                          : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-6">
              {loading ? (
                <div className="grid gap-5 md:grid-cols-2">
                  {[0, 1, 2, 3].map((i) => (
                    <DealCardSkeleton key={i} />
                  ))}
                </div>
              ) : error ? (
                <EmptyState
                  title="Valami félrement"
                  text={error}
                  actionLabel="Újrapróbálom"
                  onAction={() => void runSearch(lastSearch)}
                />
              ) : sortedDeals.length === 0 ? (
                <EmptyState
                  title="Ebben a keretben most nincs találat"
                  text="Próbálj nagyobb keretet, másik indulási repteret vagy rövidebb utat – Bécsből és Pozsonyból gyakran olcsóbb a járat."
                />
              ) : (
                <div className="grid gap-5 md:grid-cols-2">
                  {sortedDeals.map((deal, i) => (
                    <div key={deal.id} className="animate-fade-up flex" style={{ animationDelay: `${i * 60}ms` }}>
                      <div className="w-full [&>article]:h-full">
                        <DealCard
                          deal={deal}
                          budgetHuf={lastSearch.budgetHuf}
                          onRequestItinerary={openItinerary}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </main>

      {itinerary && (
        <ItineraryModal
          key={`${itinerary.deal.id}:${itinerary.paidSessionId ?? ''}`}
          deal={itinerary.deal}
          paidSessionId={itinerary.paidSessionId}
          onClose={closeItinerary}
        />
      )}

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <span className="font-semibold text-slate-700">Keretbarát</span>
          <p>
            Demó: az árak tájékoztató jellegű becslések, fejenként értendők. Foglalás előtt mindig
            ellenőrizd az aktuális árat.
          </p>
        </div>
      </footer>
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}

function EmptyState({ title, text, actionLabel, onAction }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-slate-100 text-slate-500">
        <SearchX className="size-6" aria-hidden />
      </span>
      <h3 className="mt-4 text-lg font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-sm text-sm leading-relaxed text-slate-500">{text}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
        >
          <RotateCcw className="size-4" aria-hidden />
          {actionLabel}
        </button>
      )}
    </div>
  );
}
