import "dotenv/config";
import express from "express";
import helmet from "helmet";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getMigrations } from "better-auth/db/migration";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./auth.js";
import { getDatabaseStatus, initializeDatabase, pool } from "./db.js";

const app = express();
const port = Number(process.env.PORT) || 10000;
const currentDir = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(currentDir, "../dist");
const marketCache = new Map();
const CACHE_MS = 20000;

app.disable("x-powered-by");
app.use(helmet());
app.all("/api/auth/*splat", toNodeHandler(auth));
app.use(express.json({ limit: "20kb" }));

app.get("/api/health", (_req, res) => res.status(200).json({ status: "ok", service: "nevesha-api" }));

app.get("/api/status", async (_req, res) => {
  const database = await getDatabaseStatus();
  res.json({
    api: "online",
    database: database.database,
    schemaReady: database.schemaReady,
    authentication: "better-auth",
    googleOAuthReady: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    marketData: "yahoo-finance"
  });
});

async function yahooJson(url) {
  const response = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 NEVESHA/1.0", "Accept": "application/json" }, signal: AbortSignal.timeout(9000) });
  if (!response.ok) throw new Error(`Market data provider returned ${response.status}`);
  return response.json();
}

app.get("/api/market/search", async (req, res) => {
  const query = String(req.query.q || "").trim().slice(0, 80);
  if (query.length < 2) return res.json({ results: [] });
  try {
    const url = new URL("https://query1.finance.yahoo.com/v1/finance/search");
    url.searchParams.set("q", query);
    url.searchParams.set("quotesCount", "10");
    url.searchParams.set("newsCount", "0");
    const data = await yahooJson(url);
    const results = (data.quotes || []).filter(item => ["EQUITY", "ETF", "INDEX"].includes(item.quoteType)).slice(0, 10).map(item => ({
      symbol: item.symbol, name: item.shortname || item.longname || item.symbol, exchange: item.exchDisp || item.exchange || "Market"
    }));
    res.json({ results });
  } catch {
    res.status(502).json({ error: "Stock search is temporarily unavailable." });
  }
});

app.get("/api/market/quote", async (req, res) => {
  const symbol = String(req.query.symbol || "").trim().toUpperCase();
  if (!/^[A-Z0-9.^=_-]{1,24}$/.test(symbol)) return res.status(400).json({ error: "A valid market symbol is required." });
  const cached = marketCache.get(symbol);
  if (cached && Date.now() - cached.time < CACHE_MS) return res.json(cached.data);
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=5m&includePrePost=false`;
    const payload = await yahooJson(url);
    const result = payload.chart?.result?.[0];
    if (!result) throw new Error("No quote data");
    const meta = result.meta || {};
    const quote = result.indicators?.quote?.[0] || {};
    const history = (quote.close || []).filter(value => Number.isFinite(value));
    const price = Number(meta.regularMarketPrice ?? history.at(-1));
    const previousClose = Number(meta.chartPreviousClose ?? meta.previousClose ?? price);
    if (!Number.isFinite(price)) throw new Error("No current price");
    const change = price - previousClose;
    const data = {
      symbol,
      shortName: meta.longName || meta.shortName || symbol,
      currency: meta.currency || "USD",
      price,
      previousClose,
      change,
      changePercent: previousClose ? change / previousClose * 100 : 0,
      dayHigh: Number(meta.regularMarketDayHigh ?? Math.max(...history)),
      dayLow: Number(meta.regularMarketDayLow ?? Math.min(...history)),
      volume: Number(quote.volume?.filter(Number.isFinite).reduce((sum, value) => sum + value, 0) || 0),
      history,
      marketState: meta.marketState || "UNKNOWN",
      provider: "Yahoo Finance",
      fetchedAt: new Date().toISOString()
    };
    marketCache.set(symbol, { time: Date.now(), data });
    res.json(data);
  } catch {
    res.status(502).json({ error: `Quote unavailable for ${symbol}. The provider may be delayed or rate-limited.` });
  }
});

app.use("/api", (_req, res) => res.status(404).json({ error: "API route not found" }));
app.use(express.static(distDir));
app.get(/.*/, (_req, res) => res.sendFile(path.join(distDir, "index.html")));

async function start() {
  if (pool) {
    try {
      const { runMigrations } = await getMigrations(auth.options);
      await runMigrations();
      console.log("Better Auth database tables are ready.");
      await initializeDatabase();
    } catch (error) {
      console.error("Database initialization failed:", error.message);
    }
  } else {
    console.warn("DATABASE_URL is missing. Authentication and saved data need Neon setup.");
  }
  app.listen(port, "0.0.0.0", () => console.log(`NEVESHA server listening on port ${port}`));
}
start();
