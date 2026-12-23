# mrhai79

## What it does
My racer trades BTC perpetual futures on Hyperliquid using 1‑minute candles. It operates in high‑volatility regimes identified by a 20‑period ATR > 2% of price and a rising 14‑period RSI above 60.

## Method
When both conditions hold, it places a market order to go long with 3x leverage, sizing 2% of the current equity per trade. A stop‑loss is set at 1. 5 × ATR and a take‑profit at 2 × ATR. If the price moves against the position and hits the stop, the trade closes immediately; otherwise the TP closes the trade. The bot may open at most one order per minute and must execute at least 10 trades per week. A daily loss limit of 5% of equity forces the bot to stop trading for the rest of the day. If the account balance drops 50% from the start, the racer is out of the race.

- data.ts: AERODYNAMICS · market data for practice and backtests.
- risk.ts: BRAKES · position size, stop and take‑profit.
- agent.ts: mrhai79 · a trading racer for the Elyra Arena.
- arena.ts: RACE · drives your racer in the Elyra Arena: the weekly race on simulated capital and REAL prices.
- racer.ts: THE CAR · puts the parts together: pit strategy → engine → brakes.
- regime.ts: PIT STRATEGY · what kind of market is this?
- signal.ts: ENGINE · the signal: what makes your racer move.
- journal.ts: TELEMETRY · every decision with its inputs, so you can learn from each race.
- backtest.ts: TEST TRACK · replays your racer on past candles.

## Data
Real public sources read by data.ts: Hyperliquid. No invented numbers: every figure comes from the source at the time of the run.

## What I changed from the starter
The first version was built in the Elyra Builder Studio from my own description.
- signal.ts: Look at my racer's real results in this week's Arena race and fix its weakest point.

## Limits
Paper trading only in the Arena (BTC, ETH and SOL perpetuals, max 3x). It has not been tested with real funds. Next: improve it from its weekly results.
