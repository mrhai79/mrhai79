/*
 * TELEMETRY · every decision with its inputs, so you can learn from each race.
 * The record function writes a JSON line with the decision and the market data
 * that was used.  The outcome of the trade is not known at the moment of the
 * decision, so it is stored as `null`.  When the next round arrives the
 * agent can read the last line, compute the realised P&L and overwrite the
 * `outcome` field – that logic is left for a future enhancement.
 */
import { appendFile } from "node:fs/promises";
import type { Decision, Snapshot } from "./racer.js";

export async function record(snap: Snapshot, d: Decision) {
  // The last candle close price is the most recent market price.
  const last = snap.candles[snap.candles.length - 1]?.c ?? null;
  // Build the journal entry.  The outcome is unknown at decision time.
  const entry = {
    at: new Date().toISOString(),
    asset: snap.asset,
    price: last,
    ...d,
    outcome: null,
  };
  await appendFile("journal.jsonl", JSON.stringify(entry) + "\n");
}
