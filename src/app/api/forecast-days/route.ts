import { NextResponse } from "next/server";
import { requireUser, serverError, unauthorized } from "@/lib/api";
import { TEST_MODE } from "@/lib/testMode";

type Row = {
  id: number;
  date: string;
  deadline: string;
  forecast_high_f: number | null;
  forecast_low_f: number | null;
  forecast_rain_chance: number | null;
  forecast_wind_mph: number | null;
  cities: { name: string };
  // RLS limits embedded predictions to the signed-in player's own.
  predictions: {
    high_f: number;
    low_f: number;
    rain_chance: number;
    wind_mph: number;
  }[];
};

export async function GET() {
  const { supabase, user } = await requireUser();
  if (!user) return unauthorized();

  const { data: mine, error: citiesError } = await supabase
    .from("user_cities")
    .select("city_id")
    .eq("user_id", user.id);
  if (citiesError) return serverError(citiesError);

  const cityIds = (mine ?? []).map((r) => r.city_id as number);
  if (cityIds.length === 0) return NextResponse.json({ forecast_days: [] });

  const { data, error } = await supabase
    .from("forecast_days")
    .select(
      `id, date, deadline, forecast_high_f, forecast_low_f, forecast_rain_chance,
       forecast_wind_mph, cities(name), predictions(high_f, low_f, rain_chance, wind_mph)`
    )
    .in("city_id", cityIds)
    .gt("deadline", new Date().toISOString())
    .order("date", { ascending: true });
  if (error) return serverError(error);

  return NextResponse.json({
    forecast_days: (data as unknown as Row[]).map((d) => ({
      id: d.id,
      date: d.date,
      deadline: d.deadline,
      city_name: d.cities.name,
      my_prediction: d.predictions[0] ?? null,
      // The official forecast stays hidden until a day is scored, except in
      // test mode, where the simulator needs it.
      forecast: TEST_MODE
        ? {
            high_f: d.forecast_high_f,
            low_f: d.forecast_low_f,
            rain_chance: d.forecast_rain_chance,
            wind_mph: d.forecast_wind_mph,
          }
        : null,
    })),
  });
}
