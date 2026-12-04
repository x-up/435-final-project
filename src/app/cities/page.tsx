"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, useUser } from "@/lib/client";
import type { City } from "@/lib/types";

export default function CitiesPage() {
  const user = useUser();
  const queryClient = useQueryClient();

  const all = useQuery({
    queryKey: ["cities"],
    queryFn: () => api<{ cities: City[] }>("/api/cities"),
  });
  const mine = useQuery({
    queryKey: ["my-cities"],
    queryFn: () => api<{ cities: City[] }>("/api/profile/cities"),
    enabled: !!user,
  });
  const mineIds = new Set(mine.data?.cities.map((c) => c.id));

  const toggle = useMutation({
    mutationFn: ({ id, add }: { id: number; add: boolean }) =>
      add
        ? api("/api/profile/cities", { method: "POST", body: { city_id: id } })
        : api(`/api/profile/cities/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-cities"] });
      queryClient.invalidateQueries({ queryKey: ["forecast-days"] });
    },
  });

  return (
    <div>
      <h1 className="font-display text-4xl font-bold tracking-tight">Cities</h1>
      <p className="mt-2 max-w-xl text-muted">
        Add the cities you want to forecast. Each one gets a new day to predict every morning.
      </p>
      {!user && user !== undefined && (
        <p className="mt-3">
          <Link href="/login" className="font-semibold text-front underline">Sign in</Link>{" "}
          to add cities to your list.
        </p>
      )}
      {toggle.isError && (
        <p role="alert" className="mt-3 text-bad">{(toggle.error as Error).message}</p>
      )}

      <ul className="mt-6 divide-y divide-line border-y border-line bg-panel">
        {all.isLoading && <li className="px-3 py-3 text-muted">Loading cities…</li>}
        {all.data?.cities.map((c) => {
          const added = mineIds.has(c.id);
          return (
            <li key={c.id} className="flex items-center justify-between gap-4 px-3 py-3">
              <div>
                <p className="font-semibold">{c.name}</p>
                <p className="text-sm text-muted">
                  {[c.region, c.country_code].filter(Boolean).join(", ")}
                </p>
              </div>
              {user && (
                <button
                  disabled={toggle.isPending || mine.isLoading}
                  onClick={() => toggle.mutate({ id: c.id, add: !added })}
                  className={added ? "btn btn-quiet" : "btn btn-primary"}
                >
                  {added ? "Remove" : "Add"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
