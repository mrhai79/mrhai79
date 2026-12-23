/*
 * TEST TRACK · replays your racer on past candles.
 * Run it with: npm run backtest
 * This version adds realistic trading fees, calculates the worst drawdown
 * and uses a walk‑forward approach: the first 70 % of the data is used for
 * tuning (ignored in the report) and the remaining 30 % is the test set.
 */
import { candles } from "./data.js";
import { decide } from "./racer.js";

const asset = process.argv[2] ?? "BTC";
const all = await candles(asset, "1m", 120); // 120 days of 1‑minute candles

// Walk‑forward split: 70 % training, 30 % testing
const split = Math.floor(all.length * 0.7);
const testCandles = all.slice(split);

const feeRate = 0.0001; // 0.01 % per trade (typical Hyperliquid fee)
let equity = 1;
let maxEquity = 1;
let worstDrawdown = 0;
let wins = 0;
let trades = 0;

for (let i = 60; i < testCandles.length - 1; i++) {
  const snapshot = {
    asset,
    interval: "1m",
    candles: testCandles.slice(i - 60, i + 1),
  };
  const d = await decide(snapshot);
  if (d.action === "flat") continue;

  // Calculate PnL: price change * size, minus fee
  const priceChange = (testCandles[i + 1].c - testCandles[i].c) / testCandles[i].c;
  const direction = d.action === "long" ? 1 : -1;
  const grossMove = priceChange * direction * d.size;
  const netMove = grossMove - feeRate * Math.abs(d.size);

  equity *= 1 + netMove;
  trades++;
  if (netMove > 0) wins++;

  if (equity > maxEquity) maxEquity = equity;
  const drawdown = (maxEquity - equity) / maxEquity;
  if (drawdown > worstDrawdown) worstDrawdown = drawdown;
}

const winRate = trades ? Math.round((wins / trades) * 100) : 0;
const totalReturn = ((equity - 1) * 100).toFixed(1);
const ddPercent = (worstDrawdown * 100).toFixed(1);

console.log(`${asset} · ${trades} trades · win rate ${winRate}% · return ${totalReturn}% · worst drawdown ${ddPercent}%`);
