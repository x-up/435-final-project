// Test mode adds tools for trying the game locally, where the daily cron job
// never runs. Turn it on with NEXT_PUBLIC_TEST_MODE=true in .env.local.
// The tools write real rows to Supabase, so leave it off in production.
export const TEST_MODE = process.env.NEXT_PUBLIC_TEST_MODE === "true";
