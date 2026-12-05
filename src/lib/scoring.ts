// Scoring: each prediction is worth up to 100 points, 25 per category.
//   high / low temperature: lose 2.5 points per °F off (0 at 10°F off)
//   wind: lose 1.5 points per mph off
//   rain: Brier-style. "It rained" means >= 0.01 in of precipitation.
//         predicting 100% on a rainy day (or 0% on a dry day) earns 25.
export type Prediction = {
  high_f: number;
  low_f: number;
  rain_chance: number;
  wind_mph: number;
};

export type Actual = {
  high_f: number;
  low_f: number;
  precip_in: number;
  wind_mph: number;
};

export const RAIN_THRESHOLD_IN = 0.01;

// Points per category (unrounded) plus the rounded total.
export function scoreBreakdown(p: Prediction, a: Actual) {
  const high = Math.max(0, 25 - 2.5 * Math.abs(p.high_f - a.high_f));
  const low = Math.max(0, 25 - 2.5 * Math.abs(p.low_f - a.low_f));
  const wind = Math.max(0, 25 - 1.5 * Math.abs(p.wind_mph - a.wind_mph));
  const rained = a.precip_in >= RAIN_THRESHOLD_IN ? 1 : 0;
  const rain = 25 * (1 - (p.rain_chance / 100 - rained) ** 2);
  return { high, low, wind, rain, total: Math.round(high + low + wind + rain) };
}

export function scorePrediction(p: Prediction, a: Actual): number {
  return scoreBreakdown(p, a).total;
}
