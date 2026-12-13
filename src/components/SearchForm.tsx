'use client';

import { useId, useState, type FormEvent } from 'react';
import { LoaderCircle, Search, Wallet } from 'lucide-react';
import type { AirportCode, DealSearchInput, DurationPreset, Region } from '@/types/deals';
import { BUDGET_MAX_HUF, BUDGET_MIN_HUF } from '@/lib/validation/dealSearch';
import { DURATION_LABELS, ORIGIN_LABELS, REGION_LABELS, formatHuf, formatNumber } from '@/lib/format';

const SLIDER_MIN = 30_000;
const SLIDER_MAX = 600_000;
const SLIDER_STEP = 5_000;
const BUDGET_PRESETS = [65_000, 110_000, 180_000, 350_000];

const ORIGIN_OPTIONS: { value: AirportCode; label: string }[] = (['BUD', 'VIE', 'BTS'] as const).map(
  (code) => ({ value: code, label: `${ORIGIN_LABELS[code]} (${code})` }),
);
const REGION_OPTIONS: { value: Region; label: string }[] = (
  ['anywhere', 'europe', 'asia', 'middle_east'] as const
).map((value) => ({ value, label: REGION_LABELS[value] }));
const DURATION_OPTIONS: { value: DurationPreset; label: string }[] = (
  ['weekend', 'short_trip', 'one_week'] as const
).map((value) => ({ value, label: DURATION_LABELS[value] }));

interface SearchFormProps {
  initialValue: DealSearchInput;
  loading: boolean;
  onSearch: (input: DealSearchInput) => void;
}

export default function SearchForm({ initialValue, loading, onSearch }: SearchFormProps) {
  const [budget, setBudget] = useState(initialValue.budgetHuf);
  const [origin, setOrigin] = useState<AirportCode>(initialValue.origin);
  const [region, setRegion] = useState<Region>(initialValue.region);
  const [duration, setDuration] = useState<DurationPreset>(initialValue.duration);
  const [error, setError] = useState<string | null>(null);
  const budgetId = useId();

  const sliderValue = Math.min(Math.max(budget, SLIDER_MIN), SLIDER_MAX);
  const sliderPercent = ((sliderValue - SLIDER_MIN) / (SLIDER_MAX - SLIDER_MIN)) * 100;

  const updateBudget = (value: number) => {
    setBudget(value);
    if (error) setError(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (budget < BUDGET_MIN_HUF) {
      setError(`A keret legalább ${formatHuf(BUDGET_MIN_HUF)} legyen.`);
      return;
    }
    if (budget > BUDGET_MAX_HUF) {
      setError(`A keret legfeljebb ${formatHuf(BUDGET_MAX_HUF)} lehet.`);
      return;
    }
    onSearch({ budgetHuf: budget, origin, region, duration });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_40px_-12px_rgba(15,23,42,0.18)] sm:p-6"
    >
      {/* Budget */}
      <div>
        <label htmlFor={budgetId} className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          <Wallet className="size-3.5" aria-hidden />
          Teljes keret / fő
        </label>
        <div
          className={`mt-2 flex items-baseline gap-2 rounded-2xl border bg-slate-50 px-4 py-3 transition focus-within:border-slate-900 focus-within:bg-white ${
            error ? 'border-rose-300' : 'border-slate-200'
          }`}
        >
          <input
            id={budgetId}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={budget ? formatNumber(budget) : ''}
            onChange={(e) => updateBudget(Number(e.target.value.replace(/\D/g, '').slice(0, 7)) || 0)}
            aria-invalid={Boolean(error)}
            className="w-full min-w-0 bg-transparent text-3xl font-semibold tracking-tight text-slate-900 tabular-nums outline-none placeholder:text-slate-300"
            placeholder="0"
          />
          <span className="text-lg font-medium text-slate-400">Ft</span>
        </div>

        <input
          type="range"
          min={SLIDER_MIN}
          max={SLIDER_MAX}
          step={SLIDER_STEP}
          value={sliderValue}
          onChange={(e) => updateBudget(Number(e.target.value))}
          aria-label="Keret csúszka"
          className="budget-range mt-4 w-full"
          style={{ ['--fill' as string]: `${sliderPercent}%` }}
        />
        <div className="mt-1 flex justify-between text-[11px] font-medium text-slate-400 tabular-nums">
          <span>{formatHuf(SLIDER_MIN)}</span>
          <span>{formatHuf(SLIDER_MAX)}+</span>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {BUDGET_PRESETS.map((preset) => {
            const active = budget === preset;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => updateBudget(preset)}
                aria-pressed={active}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold tabular-nums transition ${
                  active
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                {formatHuf(preset)}
              </button>
            );
          })}
        </div>
        {error && <p className="mt-2 text-sm font-medium text-rose-600">{error}</p>}
      </div>

      <div className="my-5 h-px bg-slate-100" />

      <div className="space-y-5">
        <SegmentedControl label="Indulás innen" options={ORIGIN_OPTIONS} value={origin} onChange={setOrigin} />
        <SegmentedControl label="Úti cél" options={REGION_OPTIONS} value={region} onChange={setRegion} />
        <SegmentedControl label="Időtartam" options={DURATION_OPTIONS} value={duration} onChange={setDuration} />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 px-5 py-4 text-base font-semibold text-white shadow-lg shadow-slate-900/20 transition hover:bg-slate-800 active:scale-[0.99] disabled:cursor-wait disabled:opacity-80"
      >
        {loading ? (
          <LoaderCircle className="size-5 animate-spin" aria-hidden />
        ) : (
          <Search className="size-5" aria-hidden />
        )}
        {loading ? 'Keresés…' : 'Legjobb dealek keresése'}
      </button>
    </form>
  );
}

interface SegmentedControlProps<T extends string> {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

function SegmentedControl<T extends string>({ label, options, value, onChange }: SegmentedControlProps<T>) {
  return (
    <fieldset>
      <legend className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</legend>
      <div className="mt-2 flex flex-wrap gap-1 rounded-2xl bg-slate-100 p-1">
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onChange(option.value)}
              aria-pressed={active}
              className={`flex-1 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium transition ${
                active
                  ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-900/5'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
