// method.ts
// Core signal generation for the Sealed Signal Desk agent.
// This file now implements two independent signals:
// 1. Trend signal based on 20/50 period moving averages (existing).
// 2. Volatility‑breakout signal based on recent candle range.
// A final call is only emitted when both signals agree on direction.
// If they disagree, the agent returns direction "none" with an explanation.

import { fetchCandles, fetchFunding } from "./data.js";

/** Simple moving average over an array of numbers */
function sma(values: number[], period: number): number {
  if (values.length < period) throw new Error("not enough data for SMA");
  const slice = values.slice(-period);
  const sum = slice.reduce((a, b) => a + b, 0);
  return sum / period;
}

/** Trend signal: long if 20‑MA > 50‑MA, short if opposite, else none */
function trendSignal(closePrices: number[], fundingRate: number): "long" | "short" | "none" {
  const ma20 = sma(closePrices, 20);
  const ma50 = sma(closePrices, 50);
  // Funding filter: ignore extreme rates (absolute > 0.01)
  if (Math.abs(fundingRate) > 0.01) return "none";
  if (ma20 > ma50) return "long";
  if (ma20 < ma50) return "short";
  return "none";
}

/** Volatility‑breakout signal.
 *  Uses the last 5 candles to compute average true range (ATR).
 *  If the current price breaks above (or below) the previous high (or low) by > 0.5 * ATR,
 *  we emit a long or short signal respectively.
 */
function breakoutSignal(candles: { o: number; h: number; l: number; c: number }[]): "long" | "short" | "none" {
  if (candles.length < 6) return "none"; // need at least 5 previous + current
  const recent = candles.slice(-6, -1); // previous 5 candles
  const current = candles[candles.length - 1];

  // Compute ATR over recent candles
  const trValues = recent.map((c, i) => {
    const prevClose = i === 0 ? recent[i].c : recent[i - 1].c;
    const highLow = c.h - c.l;
    const highClose = Math.abs(c.h - prevClose);
    const lowClose = Math.abs(c.l - prevClose);
    return Math.max(highLow, highClose, lowClose);
  });
  const atr = trValues.reduce((a, b) => a + b, 0) / trValues.length;

  const breakoutThreshold = 0.5 * atr;
  const prevHigh = Math.max(...recent.map(c => c.h));
  const prevLow = Math.min(...recent.map(c => c.l));

  if (current.c > prevHigh + breakoutThreshold) return "long";
  if (current.c < prevLow - breakoutThreshold) return "short";
  return "none";
}

/** Combine two signals. Return direction only when they match. */
function combineSignals(sig1: "long" | "short" | "none", sig2: "long" | "short" | "none"): "long" | "short" | "none" {
  if (sig1 === sig2 && sig1 !== "none") return sig1;
  return "none";
}

/** Main entry used by agent.ts to produce a signal. */
export async function generateSignal(asset: string, horizonHours: number) {
  // 1. Load recent candles (we use 4h interval, enough for MA & breakout)
  const now = Date.now();
  const start = now - 30 * 24 * 60 * 60 * 1000; // 30 days back
  const candles = await fetchCandles(asset, "4h", start, now);
  const closePrices = candles.map(c => Number(c.c));

  // 2. Load latest funding rate
  const fundingData = await fetchFunding(asset, now - 24 * 60 * 60 * 1000);
  const latestFunding = Number(fundingData[fundingData.length - 1].fundingRate);

  // 3. Compute both signals
  const trend = trendSignal(closePrices, latestFunding);
  const breakout = breakoutSignal(candles);

  // 4. Combine
  const direction = combineSignals(trend, breakout);

  // 5. Build result object (entry/stop/target placeholders for now)
  const entry = candles[candles.length - 1].c;
  const stop = direction === "long" ? Number(candles[candles.length - 1].l) : Number(candles[candles.length - 1].h);
  const target = direction === "long" ? Number(candles[candles.length - 1].h) : Number(candles[candles.length - 1].l);

  return {
    asset,
    direction,
    entry: Number(entry),
    stop,
    target,
    horizonHours,
    confidence: direction === "none" ? 0 : 0.8, // simple confidence metric
    explanation:
      direction === "none"
        ? "Signals disagree or are neutral; no trade recommended."
        : `Both trend (${trend}) and breakout (${breakout}) agree on ${direction}.`,
  };
}

// Note: scorecard.ts will automatically pick up the stored calls; no changes needed here.
