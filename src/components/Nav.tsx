"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import FrontLine from "@/components/FrontLine";
import { createClient } from "@/lib/supabase/client";
import { useUser } from "@/lib/client";
import { TEST_MODE } from "@/lib/testMode";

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
    <header className="bg-night text-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-8 gap-y-3 px-5 pt-4 pb-3">
        <Link href="/" className="flex items-center gap-2.5 font-display text-xl font-bold tracking-tight">
          <svg aria-hidden width="26" height="26" viewBox="0 0 26 26">
            <circle cx="13" cy="13" r="6" fill="var(--sun)" />
            <path
              d="M13 1.5v3M13 21.5v3M1.5 13h3M21.5 13h3M4.9 4.9l2.1 2.1M19 19l2.1 2.1M4.9 21.1 7 19M19 7l2.1-2.1"
              stroke="var(--sun)"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
          Forecast Leaderboard
        </Link>
        {TEST_MODE && (
          <Link
            href="/predict"
            title="Test tools are on. Turn them off with NEXT_PUBLIC_TEST_MODE in .env.local."
            className="rounded-full bg-sun px-2.5 py-0.5 text-xs font-bold text-ink"
          >
            Test mode
          </Link>
        )}
        <nav className="flex flex-1 flex-wrap gap-x-1 gap-y-1 text-sm">
          {links
            .filter((l) => !l.auth || user)
            .map((l) => {
              const active = l.href === "/" ? pathname === "/" : pathname.startsWith(l.href);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  aria-current={active ? "page" : undefined}
                  className={
                    active
                      ? "rounded-md bg-white/15 px-3 py-1.5 font-semibold"
                      : "rounded-md px-3 py-1.5 text-white/70 hover:bg-white/10 hover:text-white"
                  }
                >
                  {l.label}
                </Link>
              );
            })}
        </nav>
        {user === undefined ? null : user ? (
          <button onClick={signOut} className="text-sm text-white/70 hover:text-white">
            Sign out
          </button>
        ) : (
          <Link href="/login" className="btn bg-white text-ink hover:bg-white/90">
            Sign in
          </Link>
        )}
      </div>
      {/* The front sits on the edge between the night header and the page. */}
      <FrontLine className="bg-[linear-gradient(var(--night)_50%,var(--fog)_50%)]" />
    </header>
  );
}
