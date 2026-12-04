"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Avatar from "@/components/Avatar";
import SignInPrompt from "@/components/SignInPrompt";
import { api, useUser } from "@/lib/client";
import { createClient } from "@/lib/supabase/client";
import type { Badge, Follow, Profile } from "@/lib/types";

export default function ProfilePage() {
  const user = useUser();
  const queryClient = useQueryClient();
  const [username, setUsername] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const me = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: () => api<{ profile: Profile; badges: Badge[] }>(`/api/profiles/${user!.id}`),
    enabled: !!user,
  });
  const following = useQuery({
    queryKey: ["follows"],
    queryFn: () => api<{ following: Follow[] }>("/api/follows"),
    enabled: !!user,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["profile"] });
    queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
  };

  const saveName = useMutation({
    mutationFn: (name: string) =>
      api("/api/profile", { method: "PATCH", body: { username: name } }),
    onSuccess: () => {
      setMessage({ ok: true, text: "Username saved." });
      refresh();
    },
    onError: (e) => setMessage({ ok: false, text: (e as Error).message }),
  });

  const upload = useMutation({
    mutationFn: async (file: File) => {
      const supabase = createClient();
      const ext = file.name.split(".").pop() ?? "jpg";
      const path = `${user!.id}/${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("avatars").upload(path, file);
      if (error) throw error;
      const { data } = supabase.storage.from("avatars").getPublicUrl(path);
      await api("/api/profile", { method: "PATCH", body: { avatar_url: data.publicUrl } });
    },
    onSuccess: () => {
      setMessage({ ok: true, text: "Profile picture updated." });
      refresh();
    },
    onError: (e) => setMessage({ ok: false, text: (e as Error).message }),
  });

  const unfollow = useMutation({
    mutationFn: (id: string) => api(`/api/follows/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["follows"] });
      queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
    },
  });

  if (user === undefined) return <p className="text-muted">Loading…</p>;
  if (user === null) return <SignInPrompt action="edit your profile" />;
  if (me.isLoading) return <p className="text-muted">Loading your profile…</p>;
  if (me.isError)
    return <p role="alert" className="text-bad">{(me.error as Error).message}</p>;

  const { profile, badges } = me.data!;
  const nameValue = username ?? profile.username;

  return (
    <div>
      <h1 className="font-display text-4xl font-bold tracking-tight">Your profile</h1>

      <div className="mt-6 flex flex-wrap items-start gap-6">
        <Avatar url={profile.avatar_url} name={profile.username} size={88} />
        <div className="flex flex-col gap-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setMessage(null);
              saveName.mutate(nameValue);
            }}
            className="flex items-end gap-3"
          >
            <label className="field">
              Username
              <input
                value={nameValue}
                onChange={(e) => setUsername(e.target.value)}
                pattern="[A-Za-z0-9_]{3,20}"
                title="3-20 letters, numbers or underscores"
                required
              />
            </label>
            <button disabled={saveName.isPending || nameValue === profile.username} className="btn btn-primary">
              Save username
            </button>
          </form>

          <label className="field">
            Profile picture
            <input
              type="file"
              accept="image/*"
              disabled={upload.isPending}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  setMessage(null);
                  upload.mutate(file);
                }
              }}
              className="!p-0 !border-0 text-sm"
            />
          </label>

          {message && (
            <p role={message.ok ? "status" : "alert"} className={message.ok ? "text-good" : "text-bad"}>
              {message.text}
            </p>
          )}
        </div>
      </div>

      <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-4">
        {[
          ["Total points", profile.total_points],
          ["Times beat the Pros", profile.beat_forecaster_count],
          ["Current streak", profile.current_streak],
          ["Best streak", profile.best_streak],
        ].map(([label, value]) => (
          <div key={label} className="bg-panel p-4">
            <dd className="num font-display text-3xl font-bold">{value}</dd>
            <dt className="text-sm text-muted">{label}</dt>
          </div>
        ))}
      </dl>

      <h2 className="mt-10 font-display text-2xl font-bold">Badges</h2>
      {badges.length === 0 ? (
        <p className="mt-2 text-muted">No badges earned yet. Your first one comes with your first scored prediction.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line border-y border-line bg-panel">
          {badges.map((b) => (
            <li key={b.name} className="px-3 py-3">
              <p className="font-semibold">{b.name}</p>
              <p className="text-sm text-muted">{b.description}</p>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-10 font-display text-2xl font-bold">Following</h2>
      {following.data?.following.length === 0 ? (
        <p className="mt-2 text-muted">
          You’re not following anyone. Open a player from the{" "}
          <Link href="/" className="font-semibold text-front underline">leaderboard</Link> to follow them.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-line border-y border-line bg-panel">
          {following.data?.following.map((f) => (
            <li key={f.id} className="flex items-center gap-3 px-3 py-3">
              <Avatar url={f.avatar_url} name={f.username} />
              <Link href={`/players/${f.id}`} className="flex-1 font-semibold hover:underline">
                {f.username}
              </Link>
              <button onClick={() => unfollow.mutate(f.id)} disabled={unfollow.isPending} className="btn btn-quiet">
                Unfollow
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
