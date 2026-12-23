/*
 * TEST · runs your method on a real example, without Elyra.
 * Run it with: npm test
 * This script calls the wallet‑analysis method with a few realistic queries
 * and prints the Markdown report that the agent would normally return.
 */
import { run } from "./method.js";

async function main() {
  const queries = [
    "BTC next 3 month", // analyze a 3‑month period for Bitcoin
    "ETH next 1 month", // analyze a 1‑month period for Ethereum
    "SOL next 6 month", // analyze a 6‑month period for Solana
  ];

  for (const q of queries) {
    console.log(`\n=== Query: ${q} ===\n`);
    try {
      const result = await run(q);
      console.log(result);
    } catch (err) {
      console.error(`Error processing '${q}':`, err);
    }
  }
}

main();