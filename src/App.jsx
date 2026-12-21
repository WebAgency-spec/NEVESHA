import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity, ArrowDownRight, ArrowUpRight, Bell, Bookmark, ChartNoAxesCombined,
  ChevronDown, CircleHelp, Clock3, Command, Compass, Globe2, LayoutDashboard,
  LineChart, LogOut, Menu, Plus, Search, Settings2, Star, TrendingDown,
  TrendingUp, X
} from "lucide-react";
import { authClient } from "./auth-client.js";

const INDEXES = [
  { symbol: "^NSEI", name: "NIFTY 50", market: "NSE · INDIA" },
  { symbol: "^BSESN", name: "SENSEX", market: "BSE · INDIA" },
  { symbol: "^GSPC", name: "S&P 500", market: "NYSE · USA" },
  { symbol: "^IXIC", name: "NASDAQ", market: "NASDAQ · USA" }
];
const DEFAULT_WATCHLIST = ["RELIANCE.NS", "TCS.NS", "HDFCBANK.NS", "INFY.NS"];
const money = (value, currency = "INR") => new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 2 }).format(value);
const compact = (value) => value == null ? "—" : new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 2 }).format(value);
const signed = (value) => `${value > 0 ? "+" : ""}${value.toFixed(2)}%`;

function Change({ value }) {
  const positive = Number(value) >= 0;
  return <span className={`change ${positive ? "positive" : "negative"}`}>{positive ? <ArrowUpRight size={14}/> : <ArrowDownRight size={14}/>} {signed(Number(value || 0))}</span>;
}

function MiniChart({ points = [], positive = true }) {
  if (points.length < 2) return <div className="mini-chart empty-chart" />;
  const min = Math.min(...points), max = Math.max(...points), span = max - min || 1;
  const path = points.map((point, i) => `${(i / (points.length - 1)) * 100},${35 - ((point - min) / span) * 30}`).join(" ");
  return <svg className="mini-chart" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><polyline points={path} fill="none" stroke={positive ? "#69c7a0" : "#e17d83"} strokeWidth="1.8" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round"/></svg>;
}

function PriceChart({ points = [], positive = true }) {
  if (points.length < 2) return <div className="chart-empty"><Activity size={22}/><span>Waiting for market data…</span></div>;
  const min = Math.min(...points), max = Math.max(...points), span = max - min || 1;
  const coords = points.map((point, i) => [i / (points.length - 1) * 1000, 250 - ((point - min) / span) * 220 - 15]);
  const line = coords.map(([x,y]) => `${x},${y}`).join(" ");
  const fill = `0,250 ${line} 1000,250`;
  return <svg className="price-chart" viewBox="0 0 1000 270" preserveAspectRatio="none" role="img" aria-label="Intraday price chart">
    {[45,100,155,210].map(y => <line key={y} x1="0" x2="1000" y1={y} y2={y} className="chart-grid"/>)}
    <polygon points={fill} fill={positive ? "url(#chartGreen)" : "url(#chartRed)"}/>
    <defs><linearGradient id="chartGreen" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#69c7a0" stopOpacity=".22"/><stop offset="100%" stopColor="#69c7a0" stopOpacity="0"/></linearGradient><linearGradient id="chartRed" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#e17d83" stopOpacity=".2"/><stop offset="100%" stopColor="#e17d83" stopOpacity="0"/></linearGradient></defs>
    <polyline points={line} fill="none" stroke={positive ? "#69c7a0" : "#e17d83"} strokeWidth="3" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>;
}

async function getQuote(symbol) {
  const response = await fetch(`/api/market/quote?symbol=${encodeURIComponent(symbol)}`);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Market data unavailable");
  return data;
}

function App() {
  const { data: session } = authClient.useSession();
  const [indexes, setIndexes] = useState([]);
  const [watchlist, setWatchlist] = useState([]);
  const [activeSymbol, setActiveSymbol] = useState("RELIANCE.NS");
  const [activeQuote, setActiveQuote] = useState(null);
  const [search, setSearch] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [period, setPeriod] = useState("1D");
  const [mobileNav, setMobileNav] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadMarket = useCallback(async () => {
    setRefreshing(true);
    try {
      const indexData = await Promise.all(INDEXES.map(async item => {
        try { return { ...item, quote: await getQuote(item.symbol) }; }
        catch { return { ...item, quote: null }; }
      }));
      setIndexes(indexData);
      const symbols = JSON.parse(localStorage.getItem("nevesha-watchlist") || JSON.stringify(DEFAULT_WATCHLIST));
      const rows = await Promise.all(symbols.map(async symbol => {
        try { return await getQuote(symbol); } catch { return { symbol, unavailable: true }; }
      }));
      setWatchlist(rows);
      setLastUpdated(new Date());
      setError("");
    } catch (err) { setError(err.message || "Could not refresh market data."); }
    finally { setRefreshing(false); setLoading(false); }
  }, []);

  useEffect(() => { loadMarket(); const id = setInterval(loadMarket, 60000); return () => clearInterval(id); }, [loadMarket]);

  useEffect(() => {
    let live = true;
    getQuote(activeSymbol).then(data => { if (live) setActiveQuote(data); }).catch(err => { if (live) setActiveQuote(null); });
    return () => { live = false; };
  }, [activeSymbol, lastUpdated]);

  useEffect(() => {
    if (search.trim().length < 2) { setResults([]); return; }
    let live = true;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const response = await fetch(`/api/market/search?q=${encodeURIComponent(search.trim())}`);
        const data = await response.json();
        if (live) setResults(data.results || []);
      } catch { if (live) setResults([]); }
      finally { if (live) setSearching(false); }
    }, 320);
    return () => { live = false; clearTimeout(timer); };
  }, [search]);

  const addToWatchlist = (symbol) => {
    const next = [...new Set([...watchlist.map(item => item.symbol), symbol])].slice(0, 20);
    localStorage.setItem("nevesha-watchlist", JSON.stringify(next));
    setSearch(""); setResults([]); loadMarket();
  };
  const removeFromWatchlist = (symbol) => {
    const next = watchlist.map(item => item.symbol).filter(item => item !== symbol);
    localStorage.setItem("nevesha-watchlist", JSON.stringify(next));
    setWatchlist(current => current.filter(item => item.symbol !== symbol));
  };

  const chartPoints = activeQuote?.history || [];
  const positive = Number(activeQuote?.changePercent || 0) >= 0;
  const movers = useMemo(() => watchlist.filter(item => !item.unavailable).sort((a,b) => (b.changePercent || 0) - (a.changePercent || 0)), [watchlist]);

  return <div className="app-frame">
    <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
      <a className="side-brand" href="/"><span className="side-logo">N</span><span>NEVESHA</span></a>
      <div className="workspace-label">WORKSPACE <ChevronDown size={13}/></div>
      <nav className="side-nav">
        <a className="nav-link selected" href="#overview"><LayoutDashboard size={17}/> Overview</a>
        <a className="nav-link" href="#watchlist"><Star size={17}/> Watchlist</a>
        <a className="nav-link" href="#markets"><Globe2 size={17}/> Markets</a>
        <a className="nav-link" href="#movers"><TrendingUp size={17}/> Market movers</a>
      </nav>
      <div className="side-bottom">
        <div className="side-note"><span className="live-indicator"/> MARKET DATA <small>Source availability varies</small></div>
        <a className="nav-link" href="#settings"><Settings2 size={17}/> Settings</a>
        {session?.user && <button className="nav-link signout" onClick={() => authClient.signOut()}><LogOut size={17}/> Sign out</button>}
        <div className="profile-mini"><div className="profile-avatar">{(session?.user?.name || session?.user?.email || "G").slice(0,1).toUpperCase()}</div><div><b>{session?.user?.name || "Guest workspace"}</b><small>{session?.user?.email || "Personal market view"}</small></div></div>
      </div>
    </aside>

    <main className="main-area">
      <header className="main-topbar">
        <button className="mobile-menu" onClick={() => setMobileNav(!mobileNav)} aria-label="Toggle navigation"><Menu size={20}/></button>
        <div className="breadcrumb">Workspace <span>/</span> <b>Overview</b></div>
        <div className="top-actions">
          <div className="market-status"><i/> MARKET DATA</div>
          <button className="icon-button" aria-label="Notifications"><Bell size={17}/></button>
          <button className="top-avatar">{(session?.user?.name || "G").slice(0,1).toUpperCase()}</button>
        </div>
      </header>

      <div className="dashboard-content" id="overview">
        <section className="welcome-row">
          <div><p className="eyebrow">MONDAY, YOUR MARKET BRIEFING</p><h1>Market overview<span>.</span></h1><p className="subheading">A focused view of the markets that matter.</p></div>
          <button className="refresh-button" onClick={loadMarket} disabled={refreshing}><Activity size={15} className={refreshing ? "spin" : ""}/>{refreshing ? "Refreshing" : "Refresh data"}</button>
        </section>

        <section className="index-grid" id="markets">
          {indexes.map(item => <article className="index-card" key={item.symbol}>
            <div className="card-top"><span>{item.name}</span><span className="index-market">{item.market}</span></div>
            <div className="index-price">{item.quote ? item.quote.price.toLocaleString("en-IN", { maximumFractionDigits: 2 }) : "—"}</div>
            <div className="index-bottom">{item.quote ? <Change value={item.quote.changePercent}/> : <span className="muted">Data unavailable</span>}<span className="index-currency">{item.quote?.currency || ""}</span></div>
            <MiniChart points={item.quote?.history || []} positive={(item.quote?.changePercent || 0) >= 0}/>
          </article>)}
        </section>

        <section className="content-grid">
          <div className="panel chart-panel">
            <div className="panel-header"><div><p className="eyebrow">MARKET EXPLORER</p><h2>Price movement</h2></div><div className="chart-symbol">{activeQuote?.shortName || activeSymbol}</div></div>
            <div className="stock-search"><Search size={16}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search stocks, companies or symbols…" aria-label="Search stocks"/>{search && <button onClick={() => setSearch("")} aria-label="Clear search"><X size={15}/></button>}
              {search.length >= 2 && <div className="search-results">{searching && <div className="search-hint">Searching markets…</div>}{!searching && results.length === 0 && <div className="search-hint">No matching securities found.</div>}{results.map(result => <button key={result.symbol} onClick={() => { setActiveSymbol(result.symbol); setSearch(""); setResults([]); }}><span><b>{result.symbol}</b><small>{result.name} · {result.exchange}</small></span><Plus size={16} onClick={e => { e.stopPropagation(); addToWatchlist(result.symbol); }}/></button>)}</div>}
            </div>
            <div className="quote-heading"><div><div className="quote-price">{activeQuote ? money(activeQuote.price, activeQuote.currency) : "—"}</div><div className="quote-change">{activeQuote ? <><Change value={activeQuote.changePercent}/><span>vs previous close</span></> : <span>Market quote unavailable</span>}</div></div><button className="watch-add" onClick={() => addToWatchlist(activeSymbol)}><Plus size={15}/> Add to watchlist</button></div>
            <div className="chart-wrap"><PriceChart points={chartPoints} positive={positive}/></div>
            <div className="chart-axis"><span>OPEN</span><span>INTRADAY</span><span>LATEST</span></div>
            <div className="chart-stats"><div><small>PREVIOUS CLOSE</small><b>{activeQuote ? money(activeQuote.previousClose, activeQuote.currency) : "—"}</b></div><div><small>DAY HIGH</small><b>{activeQuote ? money(activeQuote.dayHigh, activeQuote.currency) : "—"}</b></div><div><small>DAY LOW</small><b>{activeQuote ? money(activeQuote.dayLow, activeQuote.currency) : "—"}</b></div><div><small>VOLUME</small><b>{compact(activeQuote?.volume)}</b></div></div>
            <div className="chart-disclaimer">Intraday snapshots · Data supplied by Yahoo Finance. Availability and delay vary by exchange.</div>
          </div>

          <div className="right-column">
            <section className="panel watch-panel" id="watchlist">
              <div className="panel-header"><div><p className="eyebrow">YOUR TRACKER</p><h2>Watchlist</h2></div><span className="count-pill">{watchlist.length} / 20</span></div>
              {loading && watchlist.length === 0 ? <div className="table-empty">Loading watchlist…</div> : watchlist.length === 0 ? <div className="table-empty">Search for a company to add your first stock.</div> : <div className="watch-list">{watchlist.map(item => <div className="watch-row" key={item.symbol}><button className="watch-name" onClick={() => setActiveSymbol(item.symbol)}><b>{item.symbol.replace(".NS","")}</b><small>{item.shortName || (item.symbol.endsWith(".NS") ? "NSE · INDIA" : item.symbol)}</small></button><div className="watch-graph"><MiniChart points={item.history || []} positive={(item.changePercent || 0) >= 0}/></div><div className="watch-value"><b>{item.unavailable ? "—" : money(item.price, item.currency)}</b>{item.unavailable ? <small>Unavailable</small> : <Change value={item.changePercent}/>}</div><button className="remove-watch" onClick={() => removeFromWatchlist(item.symbol)} aria-label={`Remove ${item.symbol}`}><X size={13}/></button></div>)}</div>}
              <div className="watch-foot"><span>Saved in this browser</span><button onClick={() => document.querySelector(".stock-search input")?.focus()}>Find a stock <ArrowUpRight size={13}/></button></div>
            </section>

            <section className="panel movers-panel" id="movers">
              <div className="panel-header"><div><p className="eyebrow">WATCHLIST SNAPSHOT</p><h2>Top movers</h2></div><TrendingUp size={18} className="panel-icon"/></div>
              {movers.length ? movers.slice(0,4).map(item => <div className="mover-row" key={item.symbol}><span className="mover-symbol">{item.symbol.replace(".NS","")}</span><MiniChart points={item.history || []} positive={(item.changePercent || 0) >= 0}/><Change value={item.changePercent}/></div>) : <div className="table-empty">Mover data will appear when quotes are available.</div>}
              <p className="movers-caption">Based on your saved watchlist, not the entire exchange.</p>
            </section>
          </div>
        </section>

        {error && <div className="notice-bar"><CircleHelp size={15}/>{error}</div>}
        <footer className="dashboard-footer"><span>NEVESHA <i>·</i> MARKET INTELLIGENCE</span><span>{lastUpdated ? `UPDATED ${lastUpdated.toLocaleTimeString()}` : "WAITING FOR DATA"} <i>·</i> DATA MAY BE DELAYED</span></footer>
      </div>
    </main>
  </div>;
}

export default App;
