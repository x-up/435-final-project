import type { NextRequest } from "next/server";
import {
  noContent,
  requireUser,
  serverError,
  unauthorized,
} from "@/lib/api";

export async function DELETE(
  _request: NextRequest,
  ctx: RouteContext<"/api/follows/[id]">
) {
  const { supabase, user } = await requireUser();
  if (!user) return unauthorized();

  const { id } = await ctx.params;

  const { error } = await supabase
    .from("follows")
    .delete()
    .eq("follower_id", user.id)
    .eq("following_id", id);
  if (error) return serverError(error);

  return noContent();
}
