import { NextResponse } from "next/server";
import type { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

export const unauthorized = () =>
  NextResponse.json({ error: "Login required" }, { status: 401 });

export const badRequest = (message: string) =>
  NextResponse.json({ error: message }, { status: 400 });

export const notFound = (message = "Not found") =>
  NextResponse.json({ error: message }, { status: 404 });

export const noContent = () => new NextResponse(null, { status: 204 });

export function serverError(error: { message: string }) {
  console.error(error);
  return NextResponse.json({ error: error.message }, { status: 500 });
}

export async function parseBody<T>(
  request: Request,
  schema: z.ZodType<T>
): Promise<{ data: T } | { response: NextResponse }> {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return { response: badRequest("Body must be valid JSON") };
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      response: badRequest(`${issue.path.join(".") || "body"}: ${issue.message}`),
    };
  }
  return { data: parsed.data };
}
