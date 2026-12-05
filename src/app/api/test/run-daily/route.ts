import { NextResponse } from "next/server";
import { requireUser, serverError, unauthorized } from "@/lib/api";
import { runDailyJob } from "@/lib/daily";
import { createAdminClient } from "@/lib/supabase/admin";
import { TEST_MODE } from "@/lib/testMode";

export const maxDuration = 60;

// Test mode: runs the daily job now. Days are scored with real observed
// weather, so only days that have already ended get points.
export async function POST() {
  if (!TEST_MODE) return NextResponse.json({ error: "Test mode is off" }, { status: 404 });

  const { user } = await requireUser();
  if (!user) return unauthorized();

  try {
    return NextResponse.json(await runDailyJob(createAdminClient()));
  } catch (err) {
    return serverError(err as Error);
  }
}
