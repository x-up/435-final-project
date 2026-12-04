import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  badRequest,
  requireUser,
  serverError,
  unauthorized,
} from "@/lib/api";
import { createClient } from "@/lib/supabase/server";

const PERIODS = ["day", "week", "all"];

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;

  const period = params.get("period") ?? "week";
  if (!PERIODS.includes(period)) {
    return badRequest("period must be day, week or all");
  }

  let cityId: number | null = null;
  if (params.get("city_id") !== null) {
    cityId = Number(params.get("city_id"));
    if (!Number.isInteger(cityId)) return badRequest("city_id must be an integer");
  }

  let userIds: string[] | null = null;
  if (params.get("following") === "true") {
    const { supabase, user } = await requireUser();
    if (!user) return unauthorized();

    const { data, error } = await supabase
      .from("follows")
      .select("following_id")
      .eq("follower_id", user.id);
    if (error) return serverError(error);

    // Followed players plus yourself; The Pros are always kept by the SQL.
    userIds = [user.id, ...data.map((r) => r.following_id as string)];
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_leaderboard", {
    p_period: period,
    p_city_id: cityId,
    p_user_ids: userIds,
  });
  if (error) return serverError(error);

  return NextResponse.json({
    leaderboard: (data ?? []).map(
      (r: {
        rank: number;
        user_id: string | null;
        username: string;
        avatar_url: string | null;
        avg_points: number;
        forecasts: number;
      }) => ({
        rank: Number(r.rank),
        user_id: r.user_id,
        username: r.username,
        avatar_url: r.avatar_url,
        avg_points: Number(r.avg_points),
        forecasts: Number(r.forecasts),
      })
    ),
  });
}
