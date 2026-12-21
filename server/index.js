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
app.set("trust proxy", 1);
app.use(helmet());

const apiRateBuckets = new Map();
function apiRateLimit({ windowMs = 60_000, max = 30, message = "Too many requests. Please try again shortly." } = {}) {
  return (req, res, next) => {
    const key = req.ip || req.socket.remoteAddress || "unknown";
    const now = Date.now();
    let bucket = apiRateBuckets.get(key);
    if (!bucket || now - bucket.start >= windowMs) {
      bucket = { start: now, count: 0 };
      apiRateBuckets.set(key, bucket);
    }
    bucket.count += 1;
    if (apiRateBuckets.size > 10_000) {
      for (const [ip, entry] of apiRateBuckets) {
        if (now - entry.start >= windowMs) apiRateBuckets.delete(ip);
      }
    }
    res.set("RateLimit-Limit", String(max));
    res.set("RateLimit-Remaining", String(Math.max(0, max - bucket.count)));
    res.set("RateLimit-Reset", String(Math.ceil((bucket.start + windowMs) / 1000)));
    if (bucket.count > max) {
      res.set("Retry-After", String(Math.ceil((bucket.start + windowMs - now) / 1000)));
      return res.status(429).json({ error: message });
    }
    next();
  };
}

const marketApiLimit = apiRateLimit({ max: 40, message: "Market data request limit reached. Please wait a minute." });
const ratesApiLimit = apiRateLimit({ max: 30, message: "Rates request limit reached. Please wait a minute." });
app.all("/api/auth/*splat", toNodeHandler(auth));
app.use(express.json({ limit: "20kb" }));

app.get("/api/health", (_req, res) => res.status(200).json({ status: "ok", service: "nevesha-api" }));

const supportWindows = new Map();
function supportRateLimit(req, res, next) {
  const key = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now(); const windowMs = 60_000; const current = supportWindows.get(key) || { start: now, count: 0 };
  if (now - current.start > windowMs) { current.start = now; current.count = 0; }
  current.count += 1; supportWindows.set(key, current);
  if (current.count > 12) return res.status(429).json({ error: "NEO is taking a short pause. Please try again in a minute." });
  next();
}

app.post("/api/support/chat", supportRateLimit, async (req, res) => {
  const message = typeof req.body?.message === "string" ? req.body.message.trim().slice(0, 700) : "";
  if (!message) return res.status(400).json({ error: "Please enter a question." });
  try {
    const session = await auth.api.getSession({ headers: req.headers });
    if (!session?.user) return res.status(401).json({ error: "Please sign in to use NEO AI support." });
    if (!process.env.GROQ_API_KEY) return res.status(503).json({ error: "NEO AI is not configured yet. Built-in help is still available." });
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST", headers: { "Authorization": `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: process.env.GROQ_MODEL || "openai/gpt-oss-20b", temperature: 0.4, max_tokens: 450, messages: [
        { role: "system", content: "You are NEO, the friendly text-only educational guide inside NEVESHA, a market information and financial learning platform. Use plain language, short helpful answers and examples. Never claim to execute trades, access private account data, or know live prices unless supplied in the question. Do not give personalized investment recommendations, price predictions, or pressure users to buy/sell. Explain uncertainty and encourage learning. NEVESHA practice money is fictional. Never ask for passwords, API keys, OTPs, or payment details. No voice or audio features." },
        { role: "user", content: message }
      ] }), signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) return res.status(response.status === 429 ? 429 : 502).json({ error: "NEO AI is temporarily unavailable. Try the built-in help prompts." });
    const payload = await response.json();
    const reply = payload.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) throw new Error("Empty AI response");
    res.json({ reply: reply.trim().slice(0, 3500), provider: "Groq" });
  } catch (error) {
    console.error("NEO support request failed:", error.message);
    res.status(502).json({ error: "NEO could not reach its AI service. Please try again." });
  }
});

app.get("/api/status", async (_req, res) => {
  const database = await getDatabaseStatus();
  res.json({
    api: "online",
    database: database.database,
    schemaReady: database.schemaReady,
    authentication: "better-auth",
    googleOAuthReady: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    marketData: "NEVESHA Rates API · PPAC + Yahoo Finance",
    ratesApi: "online",
    groqSupport: process.env.GROQ_API_KEY ? "configured" : "needs_setup",
    commodities: "gold-and-silver-indicative-connected"
  });
});

async function yahooJson(url) {
  const response = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 NEVESHA/1.0", "Accept": "application/json" }, signal: AbortSignal.timeout(9000) });
  if (!response.ok) throw new Error(`Market data provider returned ${response.status}`);
  return response.json();
}

app.get("/api/market/search", marketApiLimit, async (req, res) => {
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

app.get("/api/market/quote", marketApiLimit, async (req, res) => {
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


const dailyPriceCache = new Map();
const DAILY_PRICE_CITIES = ["Hyderabad", "Delhi", "Mumbai", "Bengaluru", "Chennai", "Kolkata", "Pune", "Ahmedabad"];
const PPAC_CITY_KEYS = { Delhi: "delhi", Mumbai: "mumbai", Chennai: "chennai", Kolkata: "kolkata" };
const DAILY_CACHE_MS = 10 * 60_000;

async function ppacFuelPrices() {
  const response = await fetch("https://india-petroleum-api.vercel.app/v1/prices/latest", {
    headers: { "Accept": "application/json" }, signal: AbortSignal.timeout(9000)
  });
  if (!response.ok) throw new Error(`PPAC fuel source returned HTTP ${response.status}`);
  const payload = await response.json();
  if (payload?.success !== true || !payload?.data || !payload?.meta) throw new Error("PPAC fuel source returned an invalid response");
  return payload;
}

async function yahooBenchmark(symbol) {
  const payload = await yahooJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=5m`);
  const result = payload.chart?.result?.[0];
  const meta = result?.meta || {};
  const price = Number(meta.regularMarketPrice);
  if (!Number.isFinite(price)) throw new Error("Benchmark quote unavailable");
  const previous = Number(meta.chartPreviousClose ?? meta.previousClose ?? price);
  return { symbol, price, currency: meta.currency || "USD", changePct: previous ? ((price - previous) / previous) * 100 : 0, fetchedAt: new Date().toISOString(), provider: "Yahoo Finance" };
}

async function bhavflowMetalRates() {
  const response = await fetch("https://bhavflow.com/open-data/bhavflow-daily-rates.json", {
    headers: { "Accept": "application/json" }, signal: AbortSignal.timeout(9000)
  });
  if (!response.ok) throw new Error(`Bhavflow returned HTTP ${response.status}`);
  const payload = await response.json();
  const rows = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : [payload?.data || payload];
  const row = rows.filter(item => item && item.date).sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
  if (!row) throw new Error("Bhavflow returned no dated rate row");
  const gold24 = Number(row.gold24_inr_per_10g);
  const gold22 = Number(row.gold22_inr_per_10g);
  const gold18 = Number(row.gold18_inr_per_10g);
  const silver999 = Number(row.silver999_inr_per_kg);
  if (![gold24, gold22, gold18, silver999].every(value => Number.isFinite(value) && value > 0)) {
    throw new Error("Bhavflow returned incomplete metal rates");
  }
  return {
    date: row.date,
    basis: row.basis || "recorded",
    gold: { price: gold24 / 10, details: { price_22k: gold22 / 10, price_18k: gold18 / 10 }, unit: "INR per gram · indicative 24K" },
    silver: { price: silver999 / 1000, unit: "INR per gram · 999 silver" },
    provider: "Bhavflow",
    licence: "CC BY 4.0"
  };
}

async function buildDailyPrices(city) {
  const cached = dailyPriceCache.get(city.toLowerCase());
  if (cached && Date.now() - cached.time < DAILY_CACHE_MS) return cached.data;

  const [fuelResult, metalsResult, ironResult, copperResult, oilResult] = await Promise.allSettled([
    ppacFuelPrices(), bhavflowMetalRates(), yahooBenchmark("TIO=F"), yahooBenchmark("HG=F"), yahooBenchmark("CL=F")
  ]);
  const fuelPayload = fuelResult.status === "fulfilled" ? fuelResult.value : null;
  const fuelKey = PPAC_CITY_KEYS[city];
  const fuel = fuelPayload && fuelKey ? {
    petrol: { price: Number(fuelPayload.data.petrol?.[fuelKey]), unit: "per_litre" },
    diesel: { price: Number(fuelPayload.data.diesel?.[fuelKey]), unit: "per_litre" },
    date: fuelPayload.data.date,
    attribution: fuelPayload.meta.attribution,
    sourceUrl: "https://ppac.gov.in/"
  } : null;
  if (fuel && (!Number.isFinite(fuel.petrol.price) || !Number.isFinite(fuel.diesel.price))) {
    fuel.petrol.price = null; fuel.diesel.price = null;
  }
  const metals = metalsResult.status === "fulfilled" ? metalsResult.value : null;
  const data = {
    city,
    fetchedAt: new Date().toISOString(),
    fuel,
    gold: metals?.gold || null,
    silver: metals?.silver || null,
    metalsDate: metals?.date || null,
    metalsBasis: metals?.basis || null,
    benchmarks: [
      { name: "Iron ore", category: "62% Fe · global benchmark", quote: ironResult.status === "fulfilled" ? ironResult.value : null, unit: "USD / dry metric ton" },
      { name: "Copper", category: "COMEX futures", quote: copperResult.status === "fulfilled" ? copperResult.value : null, unit: "USD / lb" },
      { name: "Crude oil", category: "WTI futures", quote: oilResult.status === "fulfilled" ? oilResult.value : null, unit: "USD / barrel" }
    ],
    providerStatus: {
      fuel: fuelResult.status === "rejected" ? fuelResult.reason?.message || "unavailable" : fuelKey ? "ok" : "PPAC metro table does not publish this city",
      gold: metals ? "ok · Bhavflow national indicative rate, not city retail" : metalsResult.reason?.message || "unavailable",
      silver: metals ? "ok · Bhavflow national indicative rate, not city retail" : metalsResult.reason?.message || "unavailable",
      ironOre: ironResult.status === "fulfilled" ? "ok" : ironResult.reason?.message || "unavailable",
      copper: copperResult.status === "fulfilled" ? "ok" : copperResult.reason?.message || "unavailable",
      crudeOil: oilResult.status === "fulfilled" ? "ok" : oilResult.reason?.message || "unavailable"
    },
    sources: {
      fuel: "PPAC · Petroleum Planning & Analysis Cell, Government of India · four metro cities only",
      globalBenchmarks: "Yahoo Finance · futures data; may be delayed",
      metals: metals ? "Bhavflow · national indicative rates · CC BY 4.0 · excludes GST and making charges" : "Bhavflow unavailable · no metal values are estimated"
    }
  };
  dailyPriceCache.set(city.toLowerCase(), { time: Date.now(), data });
  return data;
}

async function dailyPricesHandler(req, res) {
  const requestedCity = String(req.query.city || "Hyderabad").trim().toLowerCase();
  const city = DAILY_PRICE_CITIES.find(value => value.toLowerCase() === requestedCity);
  if (!city) return res.status(400).json({ error: "Choose a supported city.", supportedCities: DAILY_PRICE_CITIES });
  try {
    const data = await buildDailyPrices(city);
    res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    res.json({ api: "NEVESHA Rates API", apiVersion: "v1", ...data });
  } catch (error) {
    console.error("NEVESHA rates fetch failed:", error.message);
    res.status(502).json({ api: "NEVESHA Rates API", error: "Rates are temporarily unavailable. Please try again shortly." });
  }
}

app.get("/api/daily-prices", ratesApiLimit, dailyPricesHandler);
app.get("/api/rates", ratesApiLimit, dailyPricesHandler);
app.get("/api/rates/docs", ratesApiLimit, (_req, res) => res.json({
  name: "NEVESHA Rates API",
  version: "v1",
  description: "Normalized market and daily-price data. Values are returned only when a provider supplies a valid quote.",
  database: "none-required",
  cacheTtlSeconds: DAILY_CACHE_MS / 1000,
  endpoints: [
    { path: "/api/rates?city=Delhi", method: "GET", description: "All available rates for a supported city." },
    { path: "/api/rates/fuel?city=Delhi", method: "GET", description: "Petrol and diesel where the provider publishes that city." },
    { path: "/api/rates/metals?city=Delhi", method: "GET", description: "National indicative gold and silver rates from Bhavflow; not city jeweller retail quotes." },
    { path: "/api/rates/commodities", method: "GET", description: "Iron ore, copper and crude-oil futures benchmarks." },
    { path: "/api/rates/status", method: "GET", description: "Provider health and last successful fetch time." }
  ],
  supportedCities: DAILY_PRICE_CITIES,
  notes: [
    "Fuel data is currently available only for Delhi, Mumbai, Chennai and Kolkata.",
    "Yahoo Finance futures quotes may be delayed and are not exchange-direct data.",
    "Gold and silver are Bhavflow national indicative estimates, not Hyderabad jeweller quotes; excludes GST and making charges. CC BY 4.0. Source: https://bhavflow.com/data/."
  ]
}));
app.get("/api/rates/fuel", ratesApiLimit, async (req, res) => {
  const requestedCity = String(req.query.city || "Hyderabad").trim().toLowerCase();
  const city = DAILY_PRICE_CITIES.find(value => value.toLowerCase() === requestedCity);
  if (!city) return res.status(400).json({ error: "Choose a supported city." });
  const data = await buildDailyPrices(city);
  res.json({ city, fuel: data.fuel, providerStatus: { fuel: data.providerStatus.fuel }, source: data.sources.fuel, fetchedAt: data.fetchedAt });
});
app.get("/api/rates/metals", ratesApiLimit, async (req, res) => {
  const requestedCity = String(req.query.city || "Hyderabad").trim().toLowerCase();
  const city = DAILY_PRICE_CITIES.find(value => value.toLowerCase() === requestedCity);
  if (!city) return res.status(400).json({ error: "Choose a supported city." });
  const data = await buildDailyPrices(city);
  res.json({ city, gold: data.gold, silver: data.silver, providerStatus: { gold: data.providerStatus.gold, silver: data.providerStatus.silver }, source: data.sources.metals, fetchedAt: data.fetchedAt });
});
app.get("/api/rates/commodities", ratesApiLimit, async (req, res) => {
  const data = await buildDailyPrices("Hyderabad");
  res.json({ benchmarks: data.benchmarks, providerStatus: { ironOre: data.providerStatus.ironOre, copper: data.providerStatus.copper, crudeOil: data.providerStatus.crudeOil }, source: data.sources.globalBenchmarks, fetchedAt: data.fetchedAt });
});
app.get("/api/rates/status", ratesApiLimit, async (req, res) => {
  const data = await buildDailyPrices("Hyderabad");
  res.json({ service: "NEVESHA Rates API", status: "online", cacheTtlSeconds: DAILY_CACHE_MS / 1000, providers: data.providerStatus, fetchedAt: data.fetchedAt });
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
