"use client";

import { useMemo, useState } from "react";
import { PAKISTAN_CITIES } from "@/lib/pakistan-cities";

export function CityPickerTrigger({
  city,
  label,
  onSelect,
  compact = false,
}: {
  city: string;
  label?: string;
  onSelect: (nextCity: string) => void;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        className={
          compact
            ? "inline-flex items-center gap-1.5 rounded-full border border-[#6366F1]/35 bg-[#0E142F] px-3 py-1 text-xs font-semibold text-[#C7D2FE] transition hover:border-[#818CF8] hover:bg-[#161F45]"
            : "flex min-h-11 w-full items-center justify-between rounded-xl border border-white/15 bg-[#080C21] px-3.5 py-2.5 text-left text-sm font-semibold text-white transition hover:border-[#818CF8]/60"
        }
        onClick={() => setOpen(true)}
        type="button"
      >
        <span className="truncate">
          {label ? `${label}: ` : ""}
          {city || "Select city"}
        </span>
        <span className="ms-2 shrink-0 text-[11px] font-bold text-[#A78BFA]">
          Change ▾
        </span>
      </button>
      {open && (
        <CityPickerModal
          currentCity={city}
          onClose={() => setOpen(false)}
          onSelect={(chosen) => {
            onSelect(chosen);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

export function CityPickerModal({
  currentCity,
  onClose,
  onSelect,
}: {
  currentCity: string;
  onClose: () => void;
  onSelect: (city: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [customCity, setCustomCity] = useState("");

  const filteredCities = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return PAKISTAN_CITIES;
    return PAKISTAN_CITIES.filter((c) => c.toLowerCase().includes(q));
  }, [query]);

  function submitCustomCity(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = customCity.trim();
    if (cleaned.length < 2) return;
    onSelect(cleaned);
  }

  return (
    <div
      aria-modal="true"
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
    >
      <div className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-t-[1.75rem] border border-[#6366F1]/30 bg-[#0E142F] text-slate-100 shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-white/10 bg-[#060918]/85 px-5 py-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#A78BFA]">
              ALL PAKISTAN
            </p>
            <h2 className="mt-0.5 text-base font-bold text-white">
              Select Your City or Tehsil
            </h2>
          </div>
          <button
            aria-label="Close city picker"
            className="rounded-lg border border-white/15 bg-[#161F45] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-[#818CF8]/50"
            onClick={onClose}
            type="button"
          >
            Close
          </button>
        </div>

        <div className="border-b border-white/10 bg-[#0E142F] p-4">
          <input
            autoFocus
            className="min-h-11 w-full rounded-xl border border-[#6366F1]/35 bg-[#060918] px-3.5 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-[#818CF8]"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search 100+ cities (e.g. Dera Ghazi Khan, Jampur, Lahore)..."
            type="search"
            value={query}
          />
        </div>

        <div className="flex-1 overflow-y-auto bg-[#060918]/65 p-3">
          {filteredCities.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#161F45]/60 p-4 text-center">
              <p className="text-sm font-semibold text-slate-200">
                No listed city matched &ldquo;{query}&rdquo;
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Enter your town or village below to match providers there.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {filteredCities.map((cityName) => {
                const active =
                  cityName.toLowerCase() === currentCity.trim().toLowerCase();
                return (
                  <button
                    className={`rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition ${
                      active
                        ? "border-[#818CF8] bg-[#4F46E5]/25 text-[#C7D2FE]"
                        : "border-white/10 bg-[#0E142F] text-slate-200 hover:border-[#818CF8]/45 hover:bg-[#161F45]"
                    }`}
                    key={cityName}
                    onClick={() => onSelect(cityName)}
                    type="button"
                  >
                    {cityName}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <form
          className="border-t border-white/10 bg-[#0E142F] p-4"
          onSubmit={submitCustomCity}
        >
          <p className="mb-2 text-xs font-semibold text-[#A78BFA]">
            Other / Enter Custom City or Town
          </p>
          <div className="flex gap-2">
            <input
              className="min-h-10 min-w-0 flex-1 rounded-xl border border-white/15 bg-[#060918] px-3 text-xs text-white outline-none placeholder:text-slate-500 focus:border-[#818CF8]"
              minLength={2}
              onChange={(event) => setCustomCity(event.target.value)}
              placeholder="Type any town, tehsil, or village..."
              value={customCity}
            />
            <button
              className="shrink-0 rounded-xl bg-gradient-to-r from-[#4F46E5] via-[#6366F1] to-[#7C3AED] px-3.5 py-2 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-40"
              disabled={customCity.trim().length < 2}
              type="submit"
            >
              Use City
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
