import type { NextRequest } from "next/server";
import {
  badRequest,
  noContent,
  requireUser,
  serverError,
  unauthorized,
} from "@/lib/api";

export async function DELETE(
  _request: NextRequest,
  ctx: RouteContext<"/api/profile/cities/[id]">
) {
  const { supabase, user } = await requireUser();
  if (!user) return unauthorized();

  const cityId = Number((await ctx.params).id);
  if (!Number.isInteger(cityId)) return badRequest("City id must be an integer");

  const { error } = await supabase
    .from("user_cities")
    .delete()
    .eq("user_id", user.id)
    .eq("city_id", cityId);
  if (error) return serverError(error);

  return noContent();
}
