import { NextResponse } from "next/server";
import { requireUser, serverError, unauthorized } from "@/lib/api";
import { openTomorrowFor } from "@/lib/daily";
import { createAdminClient } from "@/lib/supabase/admin";
import { TEST_MODE } from "@/lib/testMode";

// Test mode: opens tomorrow's forecast day for each city on your list, the
// same way the daily job does, so you can predict without waiting for it.
export async function POST() {
  if (!TEST_MODE) return NextResponse.json({ error: "Test mode is off" }, { status: 404 });

  const { supabase, user } = await requireUser();
  if (!user) return unauthorized();

  const { data: mine, error } = await supabase
    .from("user_cities")
    .select("city_id")
    .eq("user_id", user.id);
  if (error) return serverError(error);

  const cityIds = (mine ?? []).map((r) => r.city_id as number);
  if (cityIds.length === 0) {
    return NextResponse.json({ error: "Add a city to your list first" }, { status: 400 });
  }

  try {
    const created = await openTomorrowFor(createAdminClient(), cityIds);
    return NextResponse.json({ cities: cityIds.length, days_created: created });
  } catch (err) {
    return serverError(err as Error);
  }
}
