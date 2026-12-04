// Open-Meteo (free, no API key). One call returns the last 7 days of observed
// weather plus today and the next 2 days of forecast for a location.
export type DailyWeather = {
  date: string; // YYYY-MM-DD in the city's local time
  high_f: number | null;
  low_f: number | null;
  precip_in: number | null;
  rain_chance: number | null;
  wind_mph: number | null;
};

export type CityWeather = {
  utcOffsetSeconds: number;
  days: DailyWeather[];
  today: string;
  tomorrow: string;
};

const PAST_DAYS = 7;
const FORECAST_DAYS = 3;

export async function fetchCityWeather(
  lat: number,
  lon: number
): Promise<CityWeather> {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    daily:
      "temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max",
    temperature_unit: "fahrenheit",
    wind_speed_unit: "mph",
    precipitation_unit: "inch",
    timezone: "auto",
    past_days: String(PAST_DAYS),
    forecast_days: String(FORECAST_DAYS),
  });

  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Open-Meteo returned ${res.status}`);

  const json = await res.json();
  const d = json.daily;
  const days: DailyWeather[] = d.time.map((date: string, i: number) => ({
    date,
    high_f: d.temperature_2m_max[i],
    low_f: d.temperature_2m_min[i],
    precip_in: d.precipitation_sum[i],
    rain_chance: d.precipitation_probability_max?.[i] ?? null,
    wind_mph: d.wind_speed_10m_max[i],
  }));

  return {
    utcOffsetSeconds: json.utc_offset_seconds ?? 0,
    days,
    today: days[PAST_DAYS].date,
    tomorrow: days[PAST_DAYS + 1].date,
  };
}

// Midnight at the start of `date` in the city's local time, as an ISO string.
export function localMidnightIso(date: string, utcOffsetSeconds: number) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) - utcOffsetSeconds * 1000).toISOString();
}
