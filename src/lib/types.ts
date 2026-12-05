export type City = {
  id: number;
  name: string;
  region: string | null;
  country_code: string;
};

export type LeaderboardRow = {
  rank: number;
  user_id: string | null;
  username: string;
  avatar_url: string | null;
  avg_points: number;
  forecasts: number;
};

export type Badge = {
  name: string;
  description: string;
  icon_url: string | null;
  earned_at: string;
};

export type Profile = {
  id: string;
  username: string;
  avatar_url: string | null;
  current_streak: number;
  best_streak: number;
  total_points: number;
  beat_forecaster_count: number;
};

export type Weather = {
  high_f: number | null;
  low_f: number | null;
  rain_chance: number | null;
  wind_mph: number | null;
};

export type ForecastDay = {
  id: number;
  date: string;
  deadline: string;
  city_name: string;
  my_prediction: {
    high_f: number;
    low_f: number;
    rain_chance: number;
    wind_mph: number;
  } | null;
  forecast: Weather | null; // test mode only
};

export type PredictionRecord = {
  id: number;
  date: string;
  city_name: string;
  high_f: number;
  low_f: number;
  rain_chance: number;
  wind_mph: number;
  points: number | null;
  forecast: Weather | null;
  actual: {
    high_f: number | null;
    low_f: number | null;
    precip_in: number | null;
    wind_mph: number | null;
  } | null;
  forecaster_points: number | null;
};

export type Follow = { id: string; username: string; avatar_url: string | null };
