"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import Avatar from "@/components/Avatar";
import FrontLine from "@/components/FrontLine";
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
      <h1 className="max-w-2xl font-display text-4xl font-bold tracking-tight sm:text-5xl">Can you beat the forecast?</h1>
      <p className="mt-3 max-w-xl text-lg text-muted">
        Each day, players call tomorrow’s weather and get scored against what really happens.
        The Pros are the official forecast. Finish above their line and you’re a better forecaster.
      </p>
      {user === null && (
        <Link href="/login" className="btn btn-primary mt-5">
          Start predicting
        </Link>
      )}

      <h2 className="mt-12 font-display text-2xl font-bold">Leaderboard</h2>
      <div className="mt-4 flex flex-wrap items-end gap-4">
        <div role="group" aria-label="Time period" className="flex overflow-hidden rounded-lg border border-line bg-panel">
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
          <div className="card h-48 animate-pulse" aria-label="Loading the leaderboard" />
        ) : board.isError ? (
          <p role="alert" className="text-bad">{(board.error as Error).message}</p>
        ) : rows.length === 0 ? (
          <div className="notice">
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
          <ol className="card overflow-hidden">
            {rows.map((r, i) => {
              const isPros = r.user_id === null;
              const isMe = !!user && r.user_id === user.id;
              const beatingPros = prosIndex !== -1 && i < prosIndex;
              if (isPros) {
                return (
                  <li key="pros" className="relative bg-fog/70 px-4 pt-1 pb-3">
                    <FrontLine className="mb-2" />
                    <div className="flex items-center gap-4">
                      <span className="num w-12 shrink-0 font-display text-3xl font-bold text-muted">{r.rank}</span>
                      <div className="min-w-0 flex-1">
                        <p className="font-display text-lg font-bold">The Pros</p>
                        <p className="text-sm text-muted">The official forecast. Everyone above this front is beating it.</p>
                      </div>
                      <div className="text-right">
                        <p className="num font-display text-2xl font-bold">{r.avg_points.toFixed(1)}</p>
                        <p className="text-xs text-muted">avg points</p>
                      </div>
                    </div>
                  </li>
                );
              }
              return (
                <li
                  key={r.user_id}
                  className={`flex items-center gap-4 border-b border-line px-4 py-3 last:border-b-0 ${
                    isMe ? "bg-front/8" : "bg-panel"
                  }`}
                >
                  <span
                    className={`num w-12 shrink-0 font-display text-3xl font-bold ${
                      beatingPros ? "text-front" : "text-ink"
                    }`}
                  >
                    {r.rank}
                  </span>
                  <Avatar url={r.avatar_url} name={r.username} />
                  <div className="min-w-0 flex-1">
                    <Link href={`/players/${r.user_id}`} className="font-semibold hover:underline">
                      {r.username}
                    </Link>
                    {isMe && <span className="ml-2 rounded-full bg-front px-2 py-0.5 text-xs font-semibold text-white">You</span>}
                    <p className="text-sm text-muted">
                      {r.forecasts} {r.forecasts === 1 ? "forecast" : "forecasts"}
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
