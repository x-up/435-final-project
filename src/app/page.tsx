"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import Avatar from "@/components/Avatar";
import { api, useUser } from "@/lib/client";
import type { City, LeaderboardRow } from "@/lib/types";

const periods = [
  { value: "day", label: "Latest day", min: 1 },
  { value: "week", label: "This week", min: 3 },
  { value: "all", label: "All time", min: 10 },
] as const;

export default function LeaderboardPage() {
  const user = useUser();
  const [period, setPeriod] = useState<(typeof periods)[number]["value"]>("week");
  const [cityId, setCityId] = useState("");
  const [following, setFollowing] = useState(false);

  const cities = useQuery({
    queryKey: ["cities"],
    queryFn: () => api<{ cities: City[] }>("/api/cities"),
  });

  const board = useQuery({
    queryKey: ["leaderboard", period, cityId, following],
    queryFn: () => {
      const q = new URLSearchParams({ period });
      if (cityId) q.set("city_id", cityId);
      if (following) q.set("following", "true");
      return api<{ leaderboard: LeaderboardRow[] }>(`/api/leaderboard?${q}`);
    },
  });

  const rows = board.data?.leaderboard ?? [];
  const prosIndex = rows.findIndex((r) => r.user_id === null);
  const minForecasts = periods.find((p) => p.value === period)!.min;

  return (
    <div>
      <h1 className="font-display text-4xl font-bold tracking-tight">Leaderboard</h1>
      <p className="mt-2 max-w-xl text-muted">
        Players are ranked by average points per forecast. The Pros are the
        official forecast, so anyone listed above them is beating it.
      </p>

      <div className="mt-6 flex flex-wrap items-end gap-4">
        <div role="group" aria-label="Time period" className="flex overflow-hidden rounded-md border border-line bg-panel">
          {periods.map((p) => (
            <button
              key={p.value}
              onClick={() => setPeriod(p.value)}
              aria-pressed={period === p.value}
              className={
                period === p.value
                  ? "bg-ink px-4 py-2 text-sm font-semibold text-panel"
                  : "px-4 py-2 text-sm text-muted hover:text-ink"
              }
            >
              {p.label}
            </button>
          ))}
        </div>

        <label className="field">
          City
          <select className="control" value={cityId} onChange={(e) => setCityId(e.target.value)}>
            <option value="">All cities</option>
            {cities.data?.cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.region ? `, ${c.region}` : ""}
              </option>
            ))}
          </select>
        </label>

        {user && (
          <label className="flex items-center gap-2 pb-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={following}
              onChange={(e) => setFollowing(e.target.checked)}
              className="size-4 accent-front"
            />
            Only people I follow
          </label>
        )}
      </div>

      <div className="mt-6">
        {board.isLoading ? (
          <p className="text-muted">Loading the leaderboard…</p>
        ) : board.isError ? (
          <p role="alert" className="text-bad">{(board.error as Error).message}</p>
        ) : rows.length === 0 ? (
          <div className="border-l-4 border-line bg-panel p-5">
            <p className="font-semibold">No one is ranked yet.</p>
            <p className="mt-1 text-muted">
              Rankings appear once a day has been scored. A player needs at least{" "}
              {minForecasts} scored {minForecasts === 1 ? "forecast" : "forecasts"} in this
              period to be ranked.{" "}
              {!user && (
                <>
                  <Link href="/login" className="font-semibold text-front underline">
                    Sign in
                  </Link>{" "}
                  to start predicting.
                </>
              )}
            </p>
          </div>
        ) : (
          <ol className="border-y border-line">
            {rows.map((r, i) => {
              const isPros = r.user_id === null;
              const beatingPros = prosIndex !== -1 && i < prosIndex;
              return (
                <li
                  key={r.user_id ?? "pros"}
                  className={
                    isPros
                      ? "flex items-center gap-4 border-y-2 border-front bg-front/10 px-3 py-3"
                      : "flex items-center gap-4 border-b border-line bg-panel px-3 py-3 last:border-b-0"
                  }
                >
                  <span className="num w-12 shrink-0 font-display text-3xl font-bold">
                    {r.rank}
                  </span>
                  <Avatar url={r.avatar_url} name={r.username} />
                  <div className="min-w-0 flex-1">
                    {isPros ? (
                      <p className="font-semibold">The Pros</p>
                    ) : (
                      <Link href={`/players/${r.user_id}`} className="font-semibold hover:underline">
                        {r.username}
                      </Link>
                    )}
                    <p className="text-sm text-muted">
                      {isPros
                        ? "Official forecast. Beat this line to beat the forecaster."
                        : `${r.forecasts} ${r.forecasts === 1 ? "forecast" : "forecasts"}${
                            beatingPros ? " · beating the Pros" : ""
                          }`}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="num font-display text-2xl font-bold">{r.avg_points.toFixed(1)}</p>
                    <p className="text-xs text-muted">avg points</p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}
