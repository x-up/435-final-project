import { z } from "zod";
import {
  badRequest,
  noContent,
  parseBody,
  requireUser,
  serverError,
  unauthorized,
} from "@/lib/api";
import { NextResponse } from "next/server";

const schema = z.object({
  username: z
    .string()
    .regex(/^[A-Za-z0-9_]{3,20}$/, "3-20 letters, numbers or underscores")
    .optional(),
  avatar_url: z.string().url().nullable().optional(),
});

export async function PATCH(request: Request) {
  const { supabase, user } = await requireUser();
  if (!user) return unauthorized();

  const parsed = await parseBody(request, schema);
  if ("response" in parsed) return parsed.response;

  const updates: { username?: string; avatar_url?: string | null } = {};
  if (parsed.data.username !== undefined) updates.username = parsed.data.username;
  if (parsed.data.avatar_url !== undefined) updates.avatar_url = parsed.data.avatar_url;
  if (Object.keys(updates).length === 0) {
    return badRequest("Provide username and/or avatar_url");
  }

  const { error } = await supabase.from("profiles").update(updates).eq("id", user.id);
  if (error) {
    if (error.code === "23505") {
      return NextResponse.json({ error: "Username already taken" }, { status: 409 });
    }
    return serverError(error);
  }

  return noContent();
}
