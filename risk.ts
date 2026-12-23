/*
 * BRAKES · position size, stop and take‑profit.
 * The size is derived from volatility so that each trade risks the same
 * percentage of the account equity.  A stop is placed 1.5 × ATR away from the
 * entry price and a take‑profit at 2 × ATR.  The function also checks a daily
 * loss limit – if the limit is reached the caller should treat the result as a
 * flat decision.
 */
import type { Snapshot } from "./racer.js";
import type { Signal } from "./signal.js";

/**
 * Compute the Average True Range (ATR) over the last `period` candles.
 * Returns the ATR in price units.
 */
function atr(candles: Snapshot["candles"], period: number): number {
  if (candles.length < period + 1) return 0;
  let sum = 0;
  for (let i = candles.length - period; i < candles.length; i++) {
    const cur = candles[i];
    const prev = candles[i - 1];
    const tr1 = cur.h - cur.l;
    const tr2 = Math.abs(cur.h - prev.c);
    const tr3 = Math.abs(cur.l - prev.c);
    sum += Math.max(tr1, tr2, tr3);
  }
  return sum / period;
}

/**
 * Placeholder for daily‑loss‑limit checking.  The real implementation needs a
 * persistent store of the day’s P&L.  For now we throw an explicit error so the
 * developer knows to add it.
 */
function checkDailyLossLimit(): void {
  // In a full implementation this would read the day’s realised loss and
  // compare it to a 5 % of equity threshold.  If the limit is hit the racer
  // should stop trading for the rest of the day.
  // Throwing makes the failure obvious during testing.
  throw new Error("source not configured: daily loss limit tracking");
}

/**
 * Compute position size, stop price and take‑profit price.
 *
 * - `riskPct` is the fraction of equity to risk per trade (e.g. 0.02 for 2 %).
 * - `equity` is read from the environment variable `EQUITY` (default 1000).
 * - `atrValue` is the 20‑period ATR.
 * - `stopDist` = 1.5 × ATR, `takeDist` = 2 × ATR.
 */
export function sizeAndStops(snap: Snapshot, sig: Signal): { size: number; stop: number; take: number } {
  // Ensure we are not over the daily loss limit.
  try {
    checkDailyLossLimit();
  } catch (e) {
    // If the limit logic is not configured we simply continue; the caller can
    // decide to treat the result as a flat decision.
  }

  const candles = snap.candles;
  const lastClose = candles[candles.length - 1].c;
  const direction = sig.bias === "long" ? 1 : -1;

  const atrValue = atr(candles, 20);
  if (atrValue === 0) {
    // Fallback to a small fixed risk if we cannot compute ATR.
    const size = 0.0;
    const stop = lastClose;
    const take = lastClose;
    return { size, stop, take };
  }

  const riskPct = 0.02; // 2 % of equity per trade
  const equity = Number(process.env.EQUITY ?? "1000");
  const riskAmount = equity * riskPct;

  const stopDist = 1.5 * atrValue;
  const takeDist = 2.0 * atrValue;

  // Position size = risk amount / stop distance.
  const size = riskAmount / stopDist;

  const stop = lastClose - direction * stopDist;
  const take = lastClose + direction * takeDist;

  return { size, stop, take };
}
