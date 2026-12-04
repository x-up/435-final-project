"use client";

import { useQuery } from "@tanstack/react-query";
import SignInPrompt from "@/components/SignInPrompt";
import { api, useUser } from "@/lib/client";
import type { PredictionRecord } from "@/lib/types";

const dash = "–";
const fmt = (n: number | null | undefined, unit = "") =>
  n === null || n === undefined ? dash : `${Math.round(n * 10) / 10}${unit}`;

function Row({ p }: { p: PredictionRecord }) {
  const scored = p.points !== null && p.actual && p.forecast;
  const beat = scored && p.forecaster_points !== null && p.points! > p.forecaster_points;
  const rained = p.actual?.precip_in != null && p.actual.precip_in >= 0.01;

  return (
    <li className="border-b border-line bg-panel p-4 last:border-b-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p>
          <span className="font-display text-xl font-bold">{p.city_name}</span>{" "}
          <span className="text-muted">
            {new Date(`${p.date}T12:00:00`).toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </span>
        </p>
        {scored ? (
          <p className="font-semibold">
            <span className="num font-display text-2xl">{p.points}</span> points
            {beat && <span className="ml-2 rounded bg-sun px-2 py-0.5 text-sm">Beat the Pros</span>}
          </p>
        ) : (
          <p className="text-muted">Awaiting results</p>
        )}
      </div>

      <table className="num mt-3 w-full text-left text-sm">
        <thead className="text-muted">
          <tr>
            <th className="py-1 pr-3 font-semibold"><span className="sr-only">Source</span></th>
            <th className="py-1 pr-3 font-semibold">High</th>
            <th className="py-1 pr-3 font-semibold">Low</th>
            <th className="py-1 pr-3 font-semibold">Rain</th>
            <th className="py-1 pr-3 font-semibold">Wind</th>
            <th className="py-1 font-semibold">Points</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-t border-line">
            <th className="py-1.5 pr-3 text-left font-semibold">You</th>
            <td className="pr-3">{fmt(p.high_f, "°")}</td>
            <td className="pr-3">{fmt(p.low_f, "°")}</td>
            <td className="pr-3">{p.rain_chance}%</td>
            <td className="pr-3">{fmt(p.wind_mph, " mph")}</td>
            <td>{fmt(p.points)}</td>
          </tr>
          {scored && (
            <>
              <tr className="border-t border-line">
                <th className="py-1.5 pr-3 text-left font-semibold">The Pros</th>
                <td className="pr-3">{fmt(p.forecast!.high_f, "°")}</td>
                <td className="pr-3">{fmt(p.forecast!.low_f, "°")}</td>
                <td className="pr-3">{p.forecast!.rain_chance === null ? dash : `${p.forecast!.rain_chance}%`}</td>
                <td className="pr-3">{fmt(p.forecast!.wind_mph, " mph")}</td>
                <td>{fmt(p.forecaster_points)}</td>
              </tr>
              <tr className="border-t border-line bg-front/10">
                <th className="py-1.5 pr-3 text-left font-semibold">Actual</th>
                <td className="pr-3">{fmt(p.actual!.high_f, "°")}</td>
                <td className="pr-3">{fmt(p.actual!.low_f, "°")}</td>
                <td className="pr-3">{rained ? "Rained" : "Dry"}</td>
                <td className="pr-3">{fmt(p.actual!.wind_mph, " mph")}</td>
                <td>{dash}</td>
              </tr>
            </>
          )}
        </tbody>
      </table>
    </li>
  );
}

export default function HistoryPage() {
  const user = useUser();
  const history = useQuery({
    queryKey: ["predictions"],
    queryFn: () => api<{ predictions: PredictionRecord[] }>("/api/predictions"),
    enabled: !!user,
  });

  if (user === undefined) return <p className="text-muted">Loading…</p>;
  if (user === null) return <SignInPrompt action="see your prediction history" />;

  const list = history.data?.predictions ?? [];
  const scored = list.filter((p) => p.points !== null);
  const beat = scored.filter(
    (p) => p.forecaster_points !== null && p.points! > p.forecaster_points
  ).length;
  const total = scored.reduce((sum, p) => sum + p.points!, 0);

  return (
    <div>
      <h1 className="font-display text-4xl font-bold tracking-tight">History</h1>
      <p className="mt-2 max-w-xl text-muted">
        Your predictions next to the official forecast and the real weather.
      </p>

      {history.isLoading ? (
        <p className="mt-6 text-muted">Loading your predictions…</p>
      ) : history.isError ? (
        <p role="alert" className="mt-6 text-bad">{(history.error as Error).message}</p>
      ) : list.length === 0 ? (
        <div className="mt-6 border-l-4 border-line bg-panel p-5">
          <p className="font-semibold">You haven’t made any predictions yet.</p>
          <p className="mt-1 text-muted">Open the Predict page to make your first one.</p>
        </div>
      ) : (
        <>
          <p className="mt-6 text-lg">
            <span className="num font-display text-3xl font-bold">{total}</span> points from{" "}
            {scored.length} scored {scored.length === 1 ? "day" : "days"}. You beat the Pros on{" "}
            <span className="num font-bold">{beat}</span>.
          </p>
          <ul className="mt-4 border-y border-line">
            {list.map((p) => (
              <Row key={p.id} p={p} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
