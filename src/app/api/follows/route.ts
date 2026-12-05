import { NextResponse } from "next/server";
import { z } from "zod";
import {
  badRequest,
  noContent,
  notFound,
  parseBody,
  requireUser,
  serverError,
  unauthorized,
} from "@/lib/api";

export async function GET() {
  const { supabase, user } = await requireUser();
  if (!user) return unauthorized();

  const { data: rows, error } = await supabase
    .from("follows")
    .select("following_id")
    .eq("follower_id", user.id);
  if (error) return serverError(error);

  const ids = (rows ?? []).map((r) => r.following_id as string);
  if (ids.length === 0) return NextResponse.json({ following: [] });

  const { data: profiles, error: profileError } = await supabase
    .from("profiles")
    .select("id, username, avatar_url")
    .in("id", ids)
    .order("username");
  if (profileError) return serverError(profileError);

  return NextResponse.json({ following: profiles });
}

const schema = z.object({ user_id: z.string().uuid() });

export async function POST(request: Request) {
  const { supabase, user } = await requireUser();
  if (!user) return unauthorized();

  const parsed = await parseBody(request, schema);
  if ("response" in parsed) return parsed.response;

  if (parsed.data.user_id === user.id) {
    return badRequest("You cannot follow yourself");
  }

  const { error } = await supabase
    .from("follows")
    .insert({ follower_id: user.id, following_id: parsed.data.user_id });

  // Already following: treat as success so the call is idempotent.
  if (error && error.code !== "23505") {
    if (error.code === "23503") return notFound("Player not found");
    return serverError(error);
  }

  return noContent();
}
