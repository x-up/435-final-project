"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import SignInPrompt from "@/components/SignInPrompt";
import { api, useUser } from "@/lib/client";
import { scoreBreakdown, type Actual, type Prediction } from "@/lib/scoring";
import { TEST_MODE } from "@/lib/testMode";
import type { ForecastDay } from "@/lib/types";

function formatDate(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function timeLeft(deadline: string) {
  const ms = new Date(deadline).getTime() - Date.now();
  if (ms <= 0) return "Closed";
  const mins = Math.floor(ms / 60_000);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `Closes in ${h} h ${m} min` : `Closes in ${m} min`;
}

// ---------- Temperature colour scale (cold blue → teal → sun → hot red) ----------
const stops: [number, [number, number, number]][] = [
  [10, [47, 91, 234]],
  [50, [31, 138, 138]],
  [72, [245, 184, 61]],
  [95, [214, 52, 44]],
];
function tempColor(t: number) {
  if (t <= stops[0][0]) return `rgb(${stops[0][1].join(",")})`;
  for (let i = 1; i < stops.length; i++) {
    const [t1, c1] = stops[i];
    const [t0, c0] = stops[i - 1];
    if (t <= t1) {
      const k = (t - t0) / (t1 - t0);
      return `rgb(${c0.map((c, j) => Math.round(c + (c1[j] - c) * k)).join(",")})`;
    }
  }
  return `rgb(${stops[stops.length - 1][1].join(",")})`;
}

function TempRange({ low, high }: { low: number | null; high: number | null }) {
  if (low === null || high === null || low > high) {
    return (
      <div className="mt-3 h-10 rounded-md border border-dashed border-line text-center text-xs leading-10 text-muted">
        {low !== null && high !== null ? "The low can’t be above the high" : "Enter a low and a high to see the day’s range"}
      </div>
    );
  }
  const min = Math.floor((low - 12) / 10) * 10;
  const max = Math.ceil((high + 12) / 10) * 10;
  const pos = (t: number) => ((t - min) / (max - min)) * 100;
  return (
    <div className="mt-3" aria-hidden>
      <div className="relative h-3 rounded-full bg-fog">
        <div
          className="absolute inset-y-0 rounded-full transition-all"
          style={{
            left: `${pos(low)}%`,
            right: `${100 - pos(high)}%`,
            background: `linear-gradient(to right, ${tempColor(low)}, ${tempColor(high)})`,
          }}
        />
      </div>
      <div className="num mt-1 flex justify-between text-xs text-muted">
        <span>{min}°</span>
        <span>
          {Math.round(high - low)}° swing
        </span>
        <span>{max}°</span>
      </div>
    </div>
  );
}

function Stepper({
  label,
  unit,
  value,
  onChange,
  min,
  fallback,
}: {
  label: string;
  unit: string;
  value: string;
  onChange: (v: string) => void;
  min?: number;
  fallback: number;
}) {
  const bump = (d: number) => {
    const base = value === "" ? fallback : Number(value);
    const next = Math.round(base + d);
    onChange(String(min !== undefined ? Math.max(min, next) : next));
  };
  return (
    <label className="field">
      <span>
        {label} <span className="font-normal text-muted">({unit})</span>
      </span>
      <div className="stepper">
        <button type="button" tabIndex={-1} aria-label={`Lower ${label}`} onClick={() => bump(-1)}>
          −
        </button>
        <input
          type="number"
          step="any"
          min={min}
          required
          inputMode="decimal"
          value={value}
          placeholder="–"
          onChange={(e) => onChange(e.target.value)}
        />
        <button type="button" tabIndex={-1} aria-label={`Raise ${label}`} onClick={() => bump(1)}>
          +
        </button>
      </div>
    </label>
  );
}

// ---------- Test mode: simulate a result without saving anything ----------
function gauss() {
  return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
}

type Simulation = {
  actual: Actual;
  rained: boolean;
  you: ReturnType<typeof scoreBreakdown>;
  pros: ReturnType<typeof scoreBreakdown>;
};

function simulate(guess: Prediction, pros: Prediction): Simulation {
  const high = Math.round(pros.high_f + gauss() * 3);
  const low = Math.min(high, Math.round(pros.low_f + gauss() * 2.5));
  const rained = Math.random() * 100 < pros.rain_chance;
  const actual: Actual = {
    high_f: high,
    low_f: low,
    precip_in: rained ? 0.25 : 0,
    wind_mph: Math.max(0, Math.round(pros.wind_mph + gauss() * 3)),
  };
  return { actual, rained, you: scoreBreakdown(guess, actual), pros: scoreBreakdown(pros, actual) };
}

function SimulationResult({ sim }: { sim: Simulation }) {
  const rows: [string, string, number, number][] = [
    ["High", `${sim.actual.high_f}°`, sim.you.high, sim.pros.high],
    ["Low", `${sim.actual.low_f}°`, sim.you.low, sim.pros.low],
    ["Rain", sim.rained ? "Rained" : "Dry", sim.you.rain, sim.pros.rain],
    ["Wind", `${sim.actual.wind_mph} mph`, sim.you.wind, sim.pros.wind],
  ];
  const beat = sim.you.total > sim.pros.total;
  return (
    <div className="settle mt-4 rounded-lg border border-sun/60 bg-sun/10 p-4" role="status">
      <p className="text-sm">
        <span className="font-semibold">Simulated result, not saved.</span>{" "}
        <span className="text-muted">Weather drawn at random around the official forecast.</span>
      </p>
      <table className="num mt-3 w-full text-left text-sm">
        <thead className="text-muted">
          <tr>
            <th className="py-1 pr-3 font-semibold"><span className="sr-only">Category</span></th>
            <th className="py-1 pr-3 font-semibold">Weather</th>
            <th className="py-1 pr-3 font-semibold">You</th>
            <th className="py-1 font-semibold">The Pros</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, weather, you, pros]) => (
            <tr key={name} className="border-t border-sun/40">
              <th className="py-1.5 pr-3 text-left font-semibold">{name}</th>
              <td className="pr-3">{weather}</td>
              <td className="pr-3">{you.toFixed(1)}</td>
              <td>{pros.toFixed(1)}</td>
            </tr>
          ))}
          <tr className="border-t-2 border-sun/60 font-bold">
            <th className="py-1.5 pr-3 text-left">Total</th>
            <td />
            <td className="pr-3 font-display text-lg">{sim.you.total}</td>
            <td className="font-display text-lg">{sim.pros.total}</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-2 text-sm font-semibold">
        {beat ? "You beat the Pros on this one." : sim.you.total === sim.pros.total ? "A tie with the Pros." : "The Pros win this one."}
      </p>
    </div>
  );
}

function DayForm({ day }: { day: ForecastDay }) {
  const queryClient = useQueryClient();
  const p = day.my_prediction;
  const [high, setHigh] = useState(p ? String(p.high_f) : "");
  const [low, setLow] = useState(p ? String(p.low_f) : "");
  const [rain, setRain] = useState(p?.rain_chance ?? 30);
  const [wind, setWind] = useState(p ? String(p.wind_mph) : "");
  const [sim, setSim] = useState<Simulation | null>(null);

  const num = (s: string) => (s.trim() === "" || Number.isNaN(Number(s)) ? null : Number(s));
  const highN = num(high);
  const lowN = num(low);
  const windN = num(wind);
  const complete = highN !== null && lowN !== null && windN !== null && lowN <= highN;

  const save = useMutation({
    mutationFn: () =>
      api("/api/predictions", {
        method: "POST",
        body: { forecast_day_id: day.id, high_f: highN, low_f: lowN, rain_chance: rain, wind_mph: windN },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["forecast-days"] }),
  });

  const f = day.forecast;
  const pros: Prediction | null =
    f && f.high_f !== null && f.low_f !== null && f.rain_chance !== null && f.wind_mph !== null
      ? { high_f: f.high_f, low_f: f.low_f, rain_chance: f.rain_chance, wind_mph: f.wind_mph }
      : null;

  const edit = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    save.reset();
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (complete) save.mutate();
      }}
      className="card overflow-hidden"
    >
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1 border-b border-line px-5 pt-4 pb-3">
        <div>
          <h2 className="font-display text-3xl font-bold tracking-tight">{day.city_name}</h2>
          <p className="text-muted">{formatDate(day.date)}</p>
        </div>
        <div className="text-right text-sm">
          {p ? (
            <p className="font-semibold text-good">Prediction saved</p>
          ) : (
            <p className="font-semibold text-warm">Not predicted yet</p>
          )}
          <p className="text-muted">{timeLeft(day.deadline)}</p>
        </div>
      </div>

      <div className="grid gap-x-8 gap-y-6 p-5 md:grid-cols-[3fr_2fr]">
        <fieldset>
          <legend className="sr-only">Temperature</legend>
          <div className="grid grid-cols-2 gap-4">
            <Stepper label="Low" unit="°F" value={low} onChange={edit(setLow)} fallback={highN !== null ? highN - 15 : 50} />
            <Stepper label="High" unit="°F" value={high} onChange={edit(setHigh)} fallback={lowN !== null ? lowN + 15 : 65} />
          </div>
          <TempRange low={lowN} high={highN} />
        </fieldset>

        <div className="flex flex-col gap-5">
          <Stepper label="Top wind" unit="mph" value={wind} onChange={edit(setWind)} min={0} fallback={10} />
          <label className="field">
            <span className="flex items-baseline justify-between">
              <span>Chance of rain</span>
              <span className="num font-display text-xl font-bold">{rain}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={rain}
              onChange={(e) => edit(setRain)(Number(e.target.value))}
              className="rain mt-1"
              style={{ "--pct": `${rain}%` } as React.CSSProperties}
            />
            <span className="flex justify-between text-xs font-normal text-muted">
              <span>Bone dry</span>
              <span>Certain rain</span>
            </span>
          </label>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-line bg-fog/60 px-5 py-3">
        <button disabled={save.isPending || !complete} className="btn btn-primary">
          {save.isPending ? "Saving…" : p ? "Update prediction" : "Save prediction"}
        </button>
        {TEST_MODE && (
          <button
            type="button"
            disabled={!complete || !pros}
            title={!pros ? "This day has no official forecast to simulate against" : undefined}
            onClick={() => complete && pros && setSim(simulate({ high_f: highN!, low_f: lowN!, rain_chance: rain, wind_mph: windN! }, pros))}
            className="btn btn-test"
          >
            {sim ? "Simulate again" : "Simulate a result"}
          </button>
        )}
        {save.isSuccess && (
          <p role="status" className="settle text-sm text-good">
            Saved. You can change it until the deadline.
          </p>
        )}
        {save.isError && (
          <p role="alert" className="text-sm text-bad">
            {(save.error as Error).message}
          </p>
        )}
      </div>

      {sim && <div className="px-5 pb-5"><SimulationResult sim={sim} /></div>}
    </form>
  );
}

function TestPanel() {
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const open = useMutation({
    mutationFn: () => api<{ cities: number; days_created: number }>("/api/test/open-days", { method: "POST" }),
    onSuccess: (r) => {
      setMessage({
        ok: true,
        text:
          r.days_created > 0
            ? `Opened ${r.days_created} new ${r.days_created === 1 ? "day" : "days"}.`
            : "Tomorrow is already open for all your cities.",
      });
      queryClient.invalidateQueries({ queryKey: ["forecast-days"] });
    },
    onError: (e) => setMessage({ ok: false, text: (e as Error).message }),
  });

  const run = useMutation({
    mutationFn: () =>
      api<{ days_scored: number; predictions_scored: number; badges_awarded: number; days_created: number }>(
        "/api/test/run-daily",
        { method: "POST" }
      ),
    onSuccess: (r) => {
      setMessage({
        ok: true,
        text: `Daily job finished: ${r.days_scored} days scored, ${r.predictions_scored} predictions scored, ${r.badges_awarded} badges awarded, ${r.days_created} days opened.`,
      });
      queryClient.invalidateQueries();
    },
    onError: (e) => setMessage({ ok: false, text: (e as Error).message }),
  });

  const busy = open.isPending || run.isPending;

  return (
    <section aria-labelledby="test-tools" className="mt-6 rounded-lg border-2 border-dashed border-sun bg-sun/10 p-5">
      <h2 id="test-tools" className="font-display text-xl font-bold">Test tools</h2>
      <p className="mt-1 max-w-2xl text-sm text-muted">
        The daily job that opens and scores days only runs on the deployed site. Use these to run it
        yourself. They write real data to your Supabase project.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button disabled={busy} onClick={() => open.mutate()} className="btn btn-test">
          {open.isPending ? "Opening…" : "Open tomorrow for my cities"}
        </button>
        <button disabled={busy} onClick={() => run.mutate()} className="btn btn-quiet">
          {run.isPending ? "Running…" : "Run the daily job now"}
        </button>
      </div>
      <p className="mt-2 text-xs text-muted">
        The daily job scores days that have already ended, using the real weather. To see points right
        away, fill in a prediction and use Simulate a result.
      </p>
      {message && (
        <p role={message.ok ? "status" : "alert"} className={`settle mt-3 text-sm font-semibold ${message.ok ? "text-good" : "text-bad"}`}>
          {message.text}
        </p>
      )}
    </section>
  );
}

export default function PredictPage() {
  const user = useUser();
  const days = useQuery({
    queryKey: ["forecast-days"],
    queryFn: () => api<{ forecast_days: ForecastDay[] }>("/api/forecast-days"),
    enabled: !!user,
  });

  if (user === undefined) return <p className="text-muted">Loading…</p>;
  if (user === null) return <SignInPrompt action="make predictions" />;

  const list = days.data?.forecast_days ?? [];

  return (
    <div>
      <h1 className="font-display text-4xl font-bold tracking-tight">Predict</h1>
      <p className="mt-2 max-w-xl text-muted">
        Call the high, low, chance of rain and top wind for each open day. Points come the next
        morning, once the real weather is in.
      </p>

      {TEST_MODE && <TestPanel />}

      <div className="mt-8 flex flex-col gap-6">
        {days.isLoading ? (
          <div className="card h-64 animate-pulse" aria-label="Loading open days" />
        ) : days.isError ? (
          <p role="alert" className="text-bad">{(days.error as Error).message}</p>
        ) : list.length === 0 ? (
          <div className="notice">
            <p className="font-semibold">No days are open for predictions.</p>
            <p className="mt-1 text-muted">
              A new day opens each morning for every city on your list.{" "}
              <Link href="/cities" className="font-semibold text-front underline">
                Choose your cities
              </Link>
              {TEST_MODE ? ", then use Open tomorrow for my cities above." : " if your list is empty."}
            </p>
          </div>
        ) : (
          list.map((d) => <DayForm key={d.id} day={d} />)
        )}
      </div>
    </div>
  );
}
