import { NextResponse } from "next/server";
import { z } from "zod";
import {
  noContent,
  parseBody,
  requireUser,
  serverError,
  unauthorized,
  notFound,
} from "@/lib/api";

export async function GET() {
  const { supabase, user } = await requireUser();
  if (!user) return unauthorized();

  const { data, error } = await supabase
    .from("user_cities")
    .select("cities(id, name, region, country_code)")
    .eq("user_id", user.id);
  if (error) return serverError(error);

  const cities = (data ?? []).map(
    (row) => row.cities as unknown as {
      id: number;
      name: string;
      region: string | null;
      country_code: string;
    }
  );

  return NextResponse.json({ cities });
}

const schema = z.object({ city_id: z.number().int() });

export async function POST(request: Request) {
  const { supabase, user } = await requireUser();
  if (!user) return unauthorized();

  const parsed = await parseBody(request, schema);
  if ("response" in parsed) return parsed.response;

  const { error } = await supabase
    .from("user_cities")
    .insert({ user_id: user.id, city_id: parsed.data.city_id });

  // Already on the list: treat as success so the call is idempotent.
  if (error && error.code !== "23505") {
    if (error.code === "23503") return notFound("City not found");
    return serverError(error);
  }

  return noContent();
}
