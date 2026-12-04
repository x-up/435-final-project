"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { useUser } from "@/lib/client";

const links = [
  { href: "/", label: "Leaderboard", auth: false },
  { href: "/predict", label: "Predict", auth: true },
  { href: "/history", label: "History", auth: true },
  { href: "/cities", label: "Cities", auth: false },
  { href: "/profile", label: "Profile", auth: true },
];

export default function Nav() {
  const user = useUser();
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();

  async function signOut() {
    await createClient().auth.signOut();
    queryClient.clear();
    router.push("/");
    router.refresh();
  }

  return (
    <header className="border-b border-line bg-panel">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-8 gap-y-2 px-5 py-3">
        <Link href="/" className="font-display text-xl font-bold tracking-tight">
          Forecast Leaderboard
        </Link>
        <nav className="flex flex-1 flex-wrap gap-x-5 gap-y-1 text-sm">
          {links
            .filter((l) => !l.auth || user)
            .map((l) => {
              const active =
                l.href === "/" ? pathname === "/" : pathname.startsWith(l.href);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  aria-current={active ? "page" : undefined}
                  className={
                    active
                      ? "border-b-2 border-front py-1 font-semibold"
                      : "border-b-2 border-transparent py-1 text-muted hover:text-ink"
                  }
                >
                  {l.label}
                </Link>
              );
            })}
        </nav>
        {user === undefined ? null : user ? (
          <button onClick={signOut} className="text-sm text-muted hover:text-ink">
            Sign out
          </button>
        ) : (
          <Link href="/login" className="btn btn-primary">
            Sign in
          </Link>
        )}
      </div>
    </header>
  );
}
