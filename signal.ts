/*
 * ENGINE · the signal: what makes your racer move.
 * Implements the member's described strategy: high‑volatility regime identified by
 * 20‑period ATR > 2 % of price and a rising 14‑period RSI above 60 for longs.
 * Added symmetric short condition: high volatility and falling RSI below 40.
 */
import type { Snapshot } from "./racer.js";
import type { Regime } from "./regime.js";

export type Signal = { bias: "long" | "short" | "flat"; strength: number; reason: string };

/** simple average of an array */
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** calculate true range for a single candle */
function trueRange(prev: number, cur: { h: number; l: number }) {
  return Math.max(cur.h - cur.l, Math.abs(cur.h - prev), Math.abs(cur.l - prev));
}

/** 20‑period ATR as absolute value */
function atr(candles: Snapshot["candles"], period = 20): number {
  if (candles.length < period + 1) return 0;
  const trs = [] as number[];
  for (let i = candles.length - period; i < candles.length; i++) {
    const prevClose = candles[i - 1].c;
    const cur = candles[i];
    trs.push(trueRange(prevClose, cur));
  }
  return avg(trs);
}

/** 14‑period RSI */
function rsi(candles: Snapshot["candles"], period = 14): number {
  if (candles.length < period + 1) return 0;
  let gain = 0,
    loss = 0;
  for (let i = candles.length - period; i < candles.length; i++) {
    const delta = candles[i].c - candles[i - 1].c;
    if (delta > 0) gain += delta; else loss -= delta; // loss as positive number
  }
  const rs = loss === 0 ? 100 : gain / loss;
  return 100 - 100 / (1 + rs);
}

/** check if RSI is rising compared to previous period */
function rsiRising(candles: Snapshot["candles"], period = 14): boolean {
  if (candles.length < period + 2) return false;
  const rsiNow = rsi(candles, period);
  const rsiPrev = rsi(candles.slice(0, -1) as any, period);
  return rsiNow > rsiPrev;
}

/** check if RSI is falling compared to previous period */
function rsiFalling(candles: Snapshot["candles"], period = 14): boolean {
  if (candles.length < period + 2) return false;
  const rsiNow = rsi(candles, period);
  const rsiPrev = rsi(candles.slice(0, -1) as any, period);
  return rsiNow < rsiPrev;
}

export function signal(snap: Snapshot, regime: Regime): Signal {
  const closes = snap.candles.map(c => c.c);
  const lastPrice = closes[closes.length - 1];

  // ATR condition: >2% of price
  const atrValue = atr(snap.candles);
  const atrOk = atrValue > 0.02 * lastPrice;

  // Long condition: RSI >60 and rising
  const rsiValue = rsi(snap.candles);
  const longOk = rsiValue > 60 && rsiRising(snap.candles);

  // Short condition: RSI <40 and falling
  const shortOk = rsiValue < 40 && rsiFalling(snap.candles);

  // Use regime flag if provided (e.g., regime.highVol) as an extra guard
  const regimeOk = (regime as any).highVol ?? true;

  if (atrOk && longOk && regimeOk) {
    return {
      bias: "long",
      strength: 1,
      reason: `High volatility (ATR ${atrValue.toFixed(2)} > 2% of price) and rising RSI ${rsiValue.toFixed(1)} (>60).`
    };
  }

  if (atrOk && shortOk && regimeOk) {
    return {
      bias: "short",
      strength: 1,
      reason: `High volatility (ATR ${atrValue.toFixed(2)} > 2% of price) and falling RSI ${rsiValue.toFixed(1)} (<40).`
    };
  }

  return {
    bias: "flat",
    strength: 0,
    reason: `No entry: ATR ok=${atrOk}, long ok=${longOk}, short ok=${shortOk}, regime ok=${regimeOk}.`
  };
}
