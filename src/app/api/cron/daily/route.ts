import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { scorePrediction } from "@/lib/scoring";
import {
  fetchCityWeather,
  localMidnightIso,
  type CityWeather,
} from "@/lib/weather";

export const maxDuration = 60;

type PendingDay = {
  id: number;
  city_id: number;
  date: string;
  forecast_high_f: number | null;
  forecast_low_f: number | null;
  forecast_rain_chance: number | null;
  forecast_wind_mph: number | null;
};

const dayMs = 24 * 60 * 60 * 1000;

function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

// Runs every morning: records yesterday's real weather, scores predictions,
// updates streaks and badges, and opens tomorrow's forecast days.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = createAdminClient();
  const now = new Date();
  const utcToday = isoDate(now);
  const utcYesterday = isoDate(new Date(now.getTime() - dayMs));

  const totals = {
    days_scored: 0,
    predictions_scored: 0,
    badges_awarded: 0,
    days_created: 0,
  };
  const touchedUsers = new Set<string>();

  // Cities to process: ones players forecast, plus any with unscored past days.
  const { data: userCities, error: ucError } = await db
    .from("user_cities")
    .select("city_id");
  if (ucError) return fail(ucError);
  const playedCityIds = new Set((userCities ?? []).map((r) => r.city_id as number));

  const { data: pendingRows, error: pendingError } = await db
    .from("forecast_days")
    .select(
      "id, city_id, date, forecast_high_f, forecast_low_f, forecast_rain_chance, forecast_wind_mph"
    )
    .is("actual_high_f", null)
    .lt("date", utcToday);
  if (pendingError) return fail(pendingError);
  const pending = (pendingRows ?? []) as PendingDay[];

  const cityIds = new Set([...playedCityIds, ...pending.map((d) => d.city_id)]);
  if (cityIds.size === 0) {
    return NextResponse.json({ ...totals });
  }

  const { data: cities, error: cityError } = await db
    .from("cities")
    .select("id, lat, lon")
    .in("id", [...cityIds]);
  if (cityError) return fail(cityError);

  for (const city of cities ?? []) {
    let weather: CityWeather;
    try {
      weather = await fetchCityWeather(city.lat, city.lon);
    } catch (err) {
      console.error(`Weather fetch failed for city ${city.id}`, err);
      continue;
    }

    // 1. Save observed weather and score predictions.
    for (const day of pending.filter((d) => d.city_id === city.id)) {
      const w = weather.days.find((x) => x.date === day.date);
      if (
        !w ||
        day.date >= weather.today ||
        w.high_f === null ||
        w.low_f === null ||
        w.precip_in === null ||
        w.wind_mph === null
      ) {
        continue; // not finished or not available yet; retry tomorrow
      }
      const actual = {
        high_f: w.high_f,
        low_f: w.low_f,
        precip_in: w.precip_in,
        wind_mph: w.wind_mph,
      };

      const hasForecast =
        day.forecast_high_f !== null &&
        day.forecast_low_f !== null &&
        day.forecast_rain_chance !== null &&
        day.forecast_wind_mph !== null;
      const forecasterPoints = hasForecast
        ? scorePrediction(
            {
              high_f: day.forecast_high_f!,
              low_f: day.forecast_low_f!,
              rain_chance: day.forecast_rain_chance!,
              wind_mph: day.forecast_wind_mph!,
            },
            actual
          )
        : null;

      const { error } = await db
        .from("forecast_days")
        .update({
          actual_high_f: actual.high_f,
          actual_low_f: actual.low_f,
          actual_precip_in: actual.precip_in,
          actual_wind_mph: actual.wind_mph,
          forecaster_points: forecasterPoints,
        })
        .eq("id", day.id);
      if (error) {
        console.error(error);
        continue;
      }
      totals.days_scored++;

      const { data: preds, error: predError } = await db
        .from("predictions")
        .select("id, user_id, high_f, low_f, rain_chance, wind_mph")
        .eq("forecast_day_id", day.id);
      if (predError) {
        console.error(predError);
        continue;
      }

      await Promise.all(
        (preds ?? []).map(async (p) => {
          const { error: updateError } = await db
            .from("predictions")
            .update({ points: scorePrediction(p, actual) })
            .eq("id", p.id);
          if (updateError) return console.error(updateError);
          totals.predictions_scored++;
          touchedUsers.add(p.user_id as string);
        })
      );
    }

    // 2. Open tomorrow for cities that have players.
    if (playedCityIds.has(city.id)) {
      const t = weather.days.find((x) => x.date === weather.tomorrow)!;
      const { data: created, error } = await db
        .from("forecast_days")
        .upsert(
          {
            city_id: city.id,
            date: weather.tomorrow,
            deadline: localMidnightIso(weather.tomorrow, weather.utcOffsetSeconds),
            forecast_high_f: t.high_f,
            forecast_low_f: t.low_f,
            forecast_rain_chance:
              t.rain_chance === null ? null : Math.round(t.rain_chance),
            forecast_wind_mph: t.wind_mph,
          },
          { onConflict: "city_id,date", ignoreDuplicates: true }
        )
        .select("id");
      if (error) console.error(error);
      else totals.days_created += created?.length ?? 0;
    }
  }

  // 3. Streaks: consecutive forecast dates (through yesterday) with a prediction.
  const { data: streakers } = await db
    .from("profiles")
    .select("id")
    .gt("current_streak", 0);
  const streakUsers = new Set([
    ...touchedUsers,
    ...(streakers ?? []).map((r) => r.id as string),
  ]);

  for (const userId of streakUsers) {
    const { data: rows, error } = await db
      .from("predictions")
      .select("forecast_days!inner(date)")
      .eq("user_id", userId)
      .lte("forecast_days.date", utcYesterday);
    if (error) {
      console.error(error);
      continue;
    }

    const dates = [
      ...new Set(
        (rows ?? []).map(
          (r) => (r.forecast_days as unknown as { date: string }).date
        )
      ),
    ].sort();

    let longest = 0;
    let run = 0;
    for (let i = 0; i < dates.length; i++) {
      const consecutive =
        i > 0 &&
        Date.parse(dates[i]) - Date.parse(dates[i - 1]) === dayMs;
      run = consecutive ? run + 1 : 1;
      longest = Math.max(longest, run);
    }
    const current = dates.length > 0 && dates[dates.length - 1] === utcYesterday ? run : 0;

    const { data: profile } = await db
      .from("profiles")
      .select("best_streak")
      .eq("id", userId)
      .single();
    await db
      .from("profiles")
      .update({
        current_streak: current,
        best_streak: Math.max(profile?.best_streak ?? 0, longest),
      })
      .eq("id", userId);
    touchedUsers.add(userId);
  }

  // 4. Badges.
  const { data: badgeRows } = await db.from("badges").select("id, name");
  const badgeIds = new Map((badgeRows ?? []).map((b) => [b.name as string, b.id as number]));

  for (const userId of touchedUsers) {
    const [{ data: scored }, { data: profile }, { data: owned }] = await Promise.all([
      db
        .from("predictions")
        .select("points, forecast_days(forecaster_points)")
        .eq("user_id", userId)
        .not("points", "is", null),
      db.from("profiles").select("best_streak").eq("id", userId).single(),
      db.from("user_badges").select("badge_id").eq("user_id", userId),
    ]);

    const earned: string[] = [];
    const rows = (scored ?? []) as unknown as {
      points: number;
      forecast_days: { forecaster_points: number | null };
    }[];
    if (rows.length >= 1) earned.push("First Forecast");
    if (rows.some((r) => r.points >= 95)) earned.push("Perfect Day");
    if (
      rows.some(
        (r) =>
          r.forecast_days.forecaster_points !== null &&
          r.points > r.forecast_days.forecaster_points
      )
    ) {
      earned.push("Beat the Pros");
    }
    const best = profile?.best_streak ?? 0;
    if (best >= 3) earned.push("3-Day Streak");
    if (best >= 7) earned.push("7-Day Streak");
    if (best >= 30) earned.push("30-Day Streak");

    const have = new Set((owned ?? []).map((o) => o.badge_id as number));
    const toInsert = earned
      .map((name) => badgeIds.get(name))
      .filter((id): id is number => id !== undefined && !have.has(id))
      .map((badge_id) => ({ user_id: userId, badge_id }));

    if (toInsert.length > 0) {
      const { error } = await db.from("user_badges").insert(toInsert);
      if (error) console.error(error);
      else totals.badges_awarded += toInsert.length;
    }
  }

  return NextResponse.json(totals);
}

function fail(error: { message: string }) {
  console.error(error);
  return NextResponse.json({ error: error.message }, { status: 500 });
}
