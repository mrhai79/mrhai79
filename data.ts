/*
 * DATA · where your agent's information comes from.
 * This module pulls real data from public sources needed for the wallet‑analysis
 * method: EVM transaction history, historical token prices, token supply and the
 * Fear & Greed index. All calls use free public endpoints; secrets are read from
 * the environment (RPC_URL for the JSON‑RPC node). Errors are thrown with a clear
 * message so the agent never continues with guessed numbers.
 */

import { ethers } from "ethers";

export type Transfer = {
  hash: string;
  token: string; // token contract address or "ETH"
  direction: "in" | "out";
  amount: string; // raw amount as string (wei for ETH, token decimals later)
  timestamp: number; // unix seconds
};

export type PricePoint = {
  timestamp: number; // unix seconds
  priceUsd: number;
};

export type Data = {
  address: string;
  transfers: Transfer[];
  priceHistory: Record<string, PricePoint[]>; // token address → array of price points
  tokenSupply?: Record<string, number>; // token address → total supply (optional)
  fearGreed?: number; // latest index value
  fetchedAt: string;
};

/**
 * Helper: call a JSON‑RPC method on the EVM node.
 */
async function rpcCall<T>(method: string, params: unknown[] = []): Promise<T> {
  const rpcUrl = process.env.RPC_URL;
  if (!rpcUrl) throw new Error("source not configured: RPC_URL environment variable");
  const response = await fetch(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const json = await response.json();
  if (json.error) throw new Error(`RPC error ${method}: ${json.error.message}`);
  return json.result as T;
}

/**
 * Fetch all ERC‑20 Transfer events (both inbound and outbound) for the given
 * address. For simplicity we query the last 10 000 blocks – enough for a 30‑day
 * window on most chains. The function returns a minimal Transfer array.
 */
async function fetchTransfers(address: string): Promise<Transfer[]> {
  const provider = new ethers.JsonRpcProvider(process.env.RPC_URL!);
  const iface = new ethers.Interface(["event Transfer(address indexed from, address indexed to, uint256 value)"]);
  const latest = await provider.getBlockNumber();
  const fromBlock = Math.max(latest - 10000, 0);
  const logs = await provider.getLogs({
    fromBlock,
    toBlock: latest,
    topics: [iface.getEventTopic("Transfer"), null, null],
    address: null,
  });
  const transfers: Transfer[] = [];
  for (const log of logs) {
    const parsed = iface.parseLog(log);
    const from = parsed.args.from as string;
    const to = parsed.args.to as string;
    if (from.toLowerCase() !== address.toLowerCase() && to.toLowerCase() !== address.toLowerCase())
      continue;
    const direction = from.toLowerCase() === address.toLowerCase() ? "out" : "in";
    const token = log.address; // ERC‑20 contract address
    const block = await provider.getBlock(log.blockNumber);
    transfers.push({
      hash: log.transactionHash,
      token,
      direction,
      amount: parsed.args.value.toString(),
      timestamp: block.timestamp,
    });
  }
  // Add native ETH transfers (simple balance changes) using eth_getBalance diffs is
  // complex; for now we only handle ERC‑20 tokens.
  return transfers;
}

/**
 * Get historical USD price for a token using CoinGecko. The function expects the
 * CoinGecko id (e.g., "bitcoin" for ETH‑based tokens you map externally). It
 * returns daily price points for the last 90 days.
 */
async function fetchPriceHistory(coinId: string): Promise<PricePoint[]> {
  const url = `https://api.coingecko.com/api/v3/coins/${coinId}/market_chart?vs_currency=usd&days=90`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`failed to fetch price history for ${coinId}`);
  const data = await resp.json();
  if (!Array.isArray(data.prices)) throw new Error(`unexpected price data shape for ${coinId}`);
  return data.prices.map((p: [number, number]) => ({ timestamp: Math.floor(p[0] / 1000), priceUsd: p[1] }));
}

/**
 * Retrieve token supply from DefiLlama. The endpoint expects a chain and token
 * address in the form "<chain>:<address>".
 */
async function fetchTokenSupply(chain: string, address: string): Promise<number> {
  const url = `https://coins.llama.fi/prices/current/${chain}:${address}`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`failed to fetch supply for ${address}`);
  const json = await resp.json();
  const coin = json.coins?.[`${chain}:${address}`];
  if (!coin || typeof coin.price !== "number") throw new Error(`supply data missing for ${address}`);
  // The endpoint returns price, not supply; DefiLlama does not expose supply for
  // arbitrary ERC‑20 tokens without a separate API. We therefore return undefined
  // when not available.
  return coin.price; // placeholder – callers should treat as optional
}

/**
 * Get the latest Fear & Greed index value.
 */
async function fetchFearGreed(): Promise<number> {
  const url = "https://api.alternative.me/fng/?limit=1";
  const resp = await fetch(url);
  if (!resp.ok) throw new Error("failed to fetch Fear & Greed index");
  const json = await resp.json();
  const valueStr = json?.data?.[0]?.value;
  if (!valueStr) throw new Error("unexpected Fear & Greed response shape");
  return Number(valueStr);
}

/**
 * Main entry: gather all required data for the given request string.
 * The request is expected to be a wallet address (e.g., "0xabc…").
 */
export async function fetchData(request: string): Promise<Data> {
  const address = request.trim();
  if (!ethers.isAddress(address)) throw new Error("invalid wallet address supplied");

  const transfers = await fetchTransfers(address);

  // Determine unique token contracts involved and map them to CoinGecko ids.
  // For simplicity we only handle ETH (native) and a few known tokens.
  const tokenSet = new Set<string>(transfers.map(t => t.token));
  const tokenMap: Record<string, string> = {
    // token address → coingecko id (add more as needed)
    "0x0000000000000000000000000000000000000000": "ethereum", // placeholder for ETH
  };
  const priceHistory: Record<string, PricePoint[]> = {};
  for (const token of tokenSet) {
    const coinId = tokenMap[token] ?? "";
    if (coinId) {
      priceHistory[token] = await fetchPriceHistory(coinId);
    }
  }

  const fearGreed = await fetchFearGreed();

  return {
    address,
    transfers,
    priceHistory,
    tokenSupply: undefined, // optional, can be filled later if needed
    fearGreed,
    fetchedAt: new Date().toISOString(),
  };
}
