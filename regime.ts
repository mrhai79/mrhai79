/*
 * PIT STRATEGY · what kind of market is this?
 * The racer needs to know if the market is in a high‑volatility regime.
 * We classify a market as "volatile" when the 20‑period ATR is larger than 2 % of the
 * current price **and** the 14‑period RSI is above 60.  If we do not have enough
 * candles to compute these indicators we return "unknown".  All other cases are
 * treated as "trending" – the racer will still trade but will not consider the
 * market to be in a special regime.
 */
import type { Snapshot } from "./racer.js";

export type Regime = "trending" | "ranging" | "volatile" | "unknown";

/**
 * Simple moving average of an array of numbers.
 */
function sma(values: number[], period: number): number | null {
  if (values.length < period) return null;
  const sum = values.slice(-period).reduce((a, b) => a + b, 0);
  return sum / period;
}

/**
 * Compute the 20‑period ATR (Average True Range).
 * True Range for a candle = max(high‑low, abs(high‑prevClose), abs(low‑prevClose)).
 */
function atr(candles: { h: number; l: number; c: number }[], period = 20): number | null {
  if (candles.length < period + 1) return null;
  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const p = candles[i - 1];
    const tr = Math.max(
      c.h - c.l,
      Math.abs(c.h - p.c),
      Math.abs(c.l - p.c)
    );
    trs.push(tr);
  }
  return sma(trs, period);
}

/**
 * Compute the 14‑period RSI.
 */
function rsi(candles: { c: number }[], period = 14): number | null {
  if (candles.length < period + 1) return null;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const change = candles[candles.length - i].c - candles[candles.length - i - 1].c;
    if (change > 0) gains += change;
    else losses -= change; // change is negative
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  for (let i = period + 1; i < candles.length; i++) {
    const change = candles[candles.length - i].c - candles[candles.length - i - 1].c;
    const gain = change > 0 ? change : 0;
    const loss = change < 0 ? -change : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
  }
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

export function regimeOf(snap: Snapshot): Regime {
  const candles = snap.candles;
  if (candles.length < 30) return "unknown"; // need at least 20+1 for ATR and 14+1 for RSI

  const lastPrice = candles[candles.length - 1].c;
  const atrVal = atr(candles);
  const rsiVal = rsi(candles);

  if (atrVal === null || rsiVal === null) return "unknown";

  const atrPct = (atrVal / lastPrice) * 100;
  if (atrPct > 2 && rsiVal > 60) return "volatile";

  return "trending";
}
