"use client";

import { use } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Avatar from "@/components/Avatar";
import { api, useUser } from "@/lib/client";
import type { Badge, Follow, Profile } from "@/lib/types";

export default function PlayerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const user = useUser();
  const queryClient = useQueryClient();
  const isMe = user?.id === id;

  const profile = useQuery({
    queryKey: ["profile", id],
    queryFn: () => api<{ profile: Profile; badges: Badge[] }>(`/api/profiles/${id}`),
  });

  const follows = useQuery({
    queryKey: ["follows"],
    queryFn: () => api<{ following: Follow[] }>("/api/follows"),
    enabled: !!user && !isMe,
  });
  const isFollowing = !!follows.data?.following.some((f) => f.id === id);

  const toggle = useMutation({
    mutationFn: () =>
      isFollowing
        ? api(`/api/follows/${id}`, { method: "DELETE" })
        : api("/api/follows", { method: "POST", body: { user_id: id } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["follows"] });
      queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
    },
  });

  if (profile.isLoading) return <p className="text-muted">Loading player…</p>;
  if (profile.isError)
    return <p role="alert" className="text-bad">{(profile.error as Error).message}</p>;

  const { profile: p, badges } = profile.data!;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-4">
        <Avatar url={p.avatar_url} name={p.username} size={72} />
        <div className="flex-1">
          <h1 className="font-display text-4xl font-bold tracking-tight">{p.username}</h1>
        </div>
        {user && !isMe && (
          <button
            onClick={() => toggle.mutate()}
            disabled={toggle.isPending || follows.isLoading}
            className={isFollowing ? "btn btn-quiet" : "btn btn-primary"}
          >
            {isFollowing ? "Unfollow" : "Follow"}
          </button>
        )}
      </div>
      {toggle.isError && (
        <p role="alert" className="mt-2 text-bad">{(toggle.error as Error).message}</p>
      )}

      <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-4">
        {[
          ["Total points", p.total_points],
          ["Times beat the Pros", p.beat_forecaster_count],
          ["Current streak", p.current_streak],
          ["Best streak", p.best_streak],
        ].map(([label, value]) => (
          <div key={label} className="bg-panel p-4">
            <dd className="num font-display text-3xl font-bold">{value}</dd>
            <dt className="text-sm text-muted">{label}</dt>
          </div>
        ))}
      </dl>

      <h2 className="mt-10 font-display text-2xl font-bold">Badges</h2>
      {badges.length === 0 ? (
        <p className="mt-2 text-muted">No badges earned yet.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line border-y border-line bg-panel">
          {badges.map((b) => (
            <li key={b.name} className="flex flex-wrap items-baseline justify-between gap-2 px-3 py-3">
              <div>
                <p className="font-semibold">{b.name}</p>
                <p className="text-sm text-muted">{b.description}</p>
              </div>
              <p className="text-sm text-muted">
                Earned {new Date(b.earned_at).toLocaleDateString()}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
