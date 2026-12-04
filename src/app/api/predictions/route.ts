import { NextResponse } from "next/server";
import { z } from "zod";
import {
  notFound,
  parseBody,
  requireUser,
  serverError,
  unauthorized,
} from "@/lib/api";

const schema = z
  .object({
    forecast_day_id: z.number().int(),
    high_f: z.number().min(-150).max(150),
    low_f: z.number().min(-150).max(150),
    rain_chance: z.number().int().min(0).max(100),
    wind_mph: z.number().min(0).max(300),
  })
  .refine((v) => v.low_f <= v.high_f, {
    message: "low_f cannot be above high_f",
    path: ["low_f"],
  });

export async function POST(request: Request) {
  const { supabase, user } = await requireUser();
  if (!user) return unauthorized();

  const parsed = await parseBody(request, schema);
  if ("response" in parsed) return parsed.response;
  const body = parsed.data;

  const { data: day, error: dayError } = await supabase
    .from("forecast_days")
    .select("id, city_id, deadline")
    .eq("id", body.forecast_day_id)
    .maybeSingle();
  if (dayError) return serverError(dayError);
  if (!day) return notFound("Forecast day not found");

  if (new Date(day.deadline).getTime() <= Date.now()) {
    return NextResponse.json({ error: "The deadline has passed" }, { status: 403 });
  }

  const { data: following, error: cityError } = await supabase
    .from("user_cities")
    .select("city_id")
    .eq("user_id", user.id)
    .eq("city_id", day.city_id)
    .maybeSingle();
  if (cityError) return serverError(cityError);
  if (!following) {
    return NextResponse.json(
      { error: "Add this city to your list first" },
      { status: 403 }
    );
  }

  const { data, error } = await supabase
    .from("predictions")
    .upsert(
      { user_id: user.id, ...body },
      { onConflict: "user_id,forecast_day_id" }
    )
    .select("id, forecast_day_id, high_f, low_f, rain_chance, wind_mph")
    .single();
  if (error) return serverError(error);

  return NextResponse.json({ prediction: data });
}

type Row = {
  id: number;
  high_f: number;
  low_f: number;
  rain_chance: number;
  wind_mph: number;
  points: number | null;
  forecast_days: {
    date: string;
    forecast_high_f: number | null;
    forecast_low_f: number | null;
    forecast_rain_chance: number | null;
    forecast_wind_mph: number | null;
    actual_high_f: number | null;
    actual_low_f: number | null;
    actual_precip_in: number | null;
    actual_wind_mph: number | null;
    forecaster_points: number | null;
    cities: { name: string };
  };
};

export async function GET() {
  const { supabase, user } = await requireUser();
  if (!user) return unauthorized();

  const { data, error } = await supabase
    .from("predictions")
    .select(
      `id, high_f, low_f, rain_chance, wind_mph, points,
       forecast_days(date, forecast_high_f, forecast_low_f, forecast_rain_chance,
         forecast_wind_mph, actual_high_f, actual_low_f, actual_precip_in,
         actual_wind_mph, forecaster_points, cities(name))`
    )
    .eq("user_id", user.id);
  if (error) return serverError(error);

  const predictions = (data as unknown as Row[])
    .map((p) => {
      const d = p.forecast_days;
      const scored = d.actual_high_f !== null;
      return {
        id: p.id,
        date: d.date,
        city_name: d.cities.name,
        high_f: p.high_f,
        low_f: p.low_f,
        rain_chance: p.rain_chance,
        wind_mph: p.wind_mph,
        points: p.points,
        forecast: scored
          ? {
              high_f: d.forecast_high_f,
              low_f: d.forecast_low_f,
              rain_chance: d.forecast_rain_chance,
              wind_mph: d.forecast_wind_mph,
            }
          : null,
        actual: scored
          ? {
              high_f: d.actual_high_f,
              low_f: d.actual_low_f,
              precip_in: d.actual_precip_in,
              wind_mph: d.actual_wind_mph,
            }
          : null,
        forecaster_points: scored ? d.forecaster_points : null,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  return NextResponse.json({ predictions });
}
