"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import SignInPrompt from "@/components/SignInPrompt";
import { api, useUser } from "@/lib/client";
import type { ForecastDay } from "@/lib/types";

function formatDate(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}

function DayForm({ day }: { day: ForecastDay }) {
  const queryClient = useQueryClient();
  const p = day.my_prediction;
  const [high, setHigh] = useState(p ? String(p.high_f) : "");
  const [low, setLow] = useState(p ? String(p.low_f) : "");
  const [rain, setRain] = useState(p?.rain_chance ?? 30);
  const [wind, setWind] = useState(p ? String(p.wind_mph) : "");

  const save = useMutation({
    mutationFn: () =>
      api("/api/predictions", {
        method: "POST",
        body: {
          forecast_day_id: day.id,
          high_f: Number(high),
          low_f: Number(low),
          rain_chance: rain,
          wind_mph: Number(wind),
        },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["forecast-days"] }),
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
      className="border-y border-line bg-panel p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-2xl font-bold">{day.city_name}</h2>
        <p className="text-muted">
          {formatDate(day.date)} · closes {new Date(day.deadline).toLocaleString(undefined, {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
          })}
        </p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <label className="field">
          High (°F)
          <input type="number" step="any" required value={high} onChange={(e) => setHigh(e.target.value)} />
        </label>
        <label className="field">
          Low (°F)
          <input type="number" step="any" required value={low} onChange={(e) => setLow(e.target.value)} />
        </label>
        <label className="field">
          Top wind (mph)
          <input type="number" min={0} step="any" required value={wind} onChange={(e) => setWind(e.target.value)} />
        </label>
        <label className="field col-span-2 sm:col-span-1">
          Chance of rain: {rain}%
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={rain}
            onChange={(e) => setRain(Number(e.target.value))}
            className="mt-2 accent-front"
          />
        </label>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-4">
        <button disabled={save.isPending} className="btn btn-primary">
          {p ? "Update prediction" : "Save prediction"}
        </button>
        {save.isSuccess && <p role="status" className="text-good">Saved. You can change it until the deadline.</p>}
        {save.isError && <p role="alert" className="text-bad">{(save.error as Error).message}</p>}
        {p && !save.isSuccess && <p className="text-sm text-muted">You’ve already predicted this day.</p>}
      </div>
    </form>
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

  return (
    <div>
      <h1 className="font-display text-4xl font-bold tracking-tight">Predict</h1>
      <p className="mt-2 max-w-xl text-muted">
        Forecast the high, low, chance of rain and top wind speed for each day
        that’s open. Points are awarded the next morning based on the real weather.
      </p>

      <div className="mt-6 flex flex-col gap-6">
        {days.isLoading ? (
          <p className="text-muted">Loading open days…</p>
        ) : days.isError ? (
          <p role="alert" className="text-bad">{(days.error as Error).message}</p>
        ) : days.data!.forecast_days.length === 0 ? (
          <div className="border-l-4 border-line bg-panel p-5">
            <p className="font-semibold">No days are open for predictions.</p>
            <p className="mt-1 text-muted">
              New days open each morning for the cities on your list.{" "}
              <Link href="/cities" className="font-semibold text-front underline">
                Add a city
              </Link>{" "}
              if your list is empty.
            </p>
          </div>
        ) : (
          days.data!.forecast_days.map((d) => <DayForm key={d.id} day={d} />)
        )}
      </div>
    </div>
  );
}
