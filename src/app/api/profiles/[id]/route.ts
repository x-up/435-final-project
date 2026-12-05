import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { notFound, serverError } from "@/lib/api";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _request: NextRequest,
  ctx: RouteContext<"/api/profiles/[id]">
) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return notFound("Profile not found");

  const supabase = await createClient();

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, username, avatar_url, current_streak, best_streak")
    .eq("id", id)
    .maybeSingle();
  if (error) return serverError(error);
  if (!profile) return notFound("Profile not found");

  const [stats, badges] = await Promise.all([
    supabase.rpc("profile_stats", { p_user_id: id }),
    supabase
      .from("user_badges")
      .select("earned_at, badges(name, description, icon_url)")
      .eq("user_id", id)
      .order("earned_at", { ascending: false }),
  ]);
  if (stats.error) return serverError(stats.error);
  if (badges.error) return serverError(badges.error);

  const s = stats.data?.[0];

  return NextResponse.json({
    profile: {
      ...profile,
      total_points: Number(s?.total_points ?? 0),
      beat_forecaster_count: Number(s?.beat_forecaster_count ?? 0),
    },
    badges: (badges.data ?? []).map((row) => {
      const b = row.badges as unknown as {
        name: string;
        description: string;
        icon_url: string | null;
      };
      return {
        name: b.name,
        description: b.description,
        icon_url: b.icon_url,
        earned_at: row.earned_at,
      };
    }),
  });
}
