import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity, ArrowDownRight, ArrowUpRight, Bell, ChevronDown, CircleHelp, Globe2,
  LayoutDashboard, LogOut, LockKeyhole, Mail, Menu, Plus, Search, Settings2,
  Star, TrendingUp, X, ArrowRight, Eye, EyeOff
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


const LOGIN_QUOTES = [
  "Understanding the market begins with understanding the questions to ask.",
  "Good decisions grow from clear information, not noise.",
  "You do not need to know everything. You only need to keep learning.",
  "The first step toward confidence is understanding what you are looking at.",
  "Markets move every day. Your knowledge can grow every day, too.",
  "A little clarity can make a complicated world feel simpler.",
  "Learn at your own pace. Your financial knowledge is your own journey."
];

function AuthScreen() {
  const [quoteIndex, setQuoteIndex] = useState(0);
  const [mode, setMode] = useState("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const timer = setInterval(() => setQuoteIndex(index => (index + 1) % LOGIN_QUOTES.length), 6500);
    return () => clearInterval(timer);
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      const result = mode === "signin"
        ? await authClient.signIn.email({ email, password, callbackURL: "/" })
        : await authClient.signUp.email({ name, email, password, callbackURL: "/" });
      if (result?.error) throw new Error(result.error.message || "Authentication failed. Please try again.");
      setMessage(mode === "signin" ? "Signed in. Loading your workspace…" : "Account created. Loading your workspace…");
    } catch (err) {
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const googleSignIn = async () => {
    setBusy(true); setError("");
    try {
      const result = await authClient.signIn.social({ provider: "google", callbackURL: "/" });
      if (result?.error) throw new Error(result.error.message || "Google sign-in could not start.");
    } catch (err) {
      setError(err.message || "Google sign-in could not start.");
      setBusy(false);
    }
  };

  return <main className="auth-page">
    <section className="auth-story">
      <a className="auth-brand" href="/"><img className="brand-image auth-brand-image" src="/nevesha-icon.png" alt="" /> NEVESHA</a>
      <div className="story-center">
        <span className="story-kicker"><i/> A CLEARER VIEW OF THE MARKETS</span>
        <div className="quote-stage" key={quoteIndex}>
          <span className="quote-mark">“</span>
          <h1>{LOGIN_QUOTES[quoteIndex]}</h1>
          <div className="quote-rule"/>
          <span className="quote-caption">A little clarity goes a long way.</span>
        </div>
      </div>
      <div className="story-bottom"><span>MARKET INTELLIGENCE, MADE CLEAR.</span><span>01 — 07</span></div>
      <div className="story-orbit orbit-one"/><div className="story-orbit orbit-two"/>
    </section>

    <section className="auth-panel">
      <div className="auth-panel-inner">
        <div className="auth-mobile-brand"><img className="brand-image auth-brand-image" src="/nevesha-icon.png" alt="" /> NEVESHA</div>
        <div className="auth-heading">
          <span className="auth-eyebrow">{mode === "signin" ? "YOUR MARKET WORKSPACE" : "GET STARTED WITH NEVESHA"}</span>
          <h2>{mode === "signin" ? "Welcome back." : "Create your account."}</h2>
          <p>{mode === "signin" ? "Sign in to continue exploring the markets." : "A clearer way to understand the markets starts here."}</p>
        </div>

        <button className="google-button" onClick={googleSignIn} disabled={busy}>
          <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.25 5.48-4.73 7.18l7.62 5.91c4.45-4.1 7.15-10.15 7.15-17.56z"/><path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.2A23.9 23.9 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.89l-7.62-5.91c-2.12 1.42-4.84 2.27-8.28 2.27-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>
          Continue with Google
        </button>

        <div className="auth-divider"><span/> <small>OR CONTINUE WITH EMAIL</small> <span/></div>

        <form className="auth-form" onSubmit={submit}>
          {mode === "signup" && <label>Your name<div className="auth-input"><Mail size={16}/><input value={name} onChange={e => setName(e.target.value)} placeholder="Your name" autoComplete="name" required/></div></label>}
          <label>Email address<div className="auth-input"><Mail size={16}/><input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required/></div></label>
          <label>Password<div className="auth-input"><LockKeyhole size={16}/><input type={showPassword ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 8 characters" autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={8} required/><button type="button" className="password-toggle" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={16}/> : <Eye size={16}/>}</button></div></label>
          {error && <p className="auth-feedback error">{error}</p>}
          {message && <p className="auth-feedback success">{message}</p>}
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"} <ArrowRight size={16}/></button>
        </form>

        <p className="auth-switch">{mode === "signin" ? "New to NEVESHA?" : "Already have an account?"} <button onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(""); setMessage(""); }}>{mode === "signin" ? "Create an account" : "Sign in"}</button></p>
        <p className="auth-terms">By continuing, you agree to use NEVESHA as an educational market-information platform. Market data may be delayed.</p>
      </div>
      <div className="auth-panel-footer"><span>© 2026 NEVESHA</span><span>BUILT FOR CLARITY</span></div>
    </section>
  </main>;
}


const EXPERIENCE_PRESETS = [
  { id: "simple", icon: "🌿", title: "Simple mode", label: "A calmer way to learn", description: "More breathing room, larger text and plain-language explanations.", features: ["Larger, clearer text", "Guided explanations", "Less visual clutter"] },
  { id: "standard", icon: "📊", title: "Standard mode", label: "The balanced experience", description: "A comfortable mix of market information, charts and helpful context.", features: ["Balanced layout", "Clear market details", "Everyday navigation"] },
  { id: "quick", icon: "⚡", title: "Quick mode", label: "More information at a glance", description: "A compact workspace that keeps more market information in view.", features: ["Compact information", "Denser dashboard", "Fast navigation"] }
];

function ExperienceScreen({ onChoose }) {
  const [selected, setSelected] = useState("standard");
  return <main className="experience-page">
    <header className="experience-header">
      <a className="experience-brand" href="/"><img src="/nevesha-icon.png" alt="" /> NEVESHA</a>
      <span className="experience-step">YOUR EXPERIENCE <i/> 01 / 02</span>
    </header>
    <section className="experience-intro">
      <span className="experience-eyebrow">A BETTER WAY TO EXPLORE THE MARKETS</span>
      <h1>How would you like<br/>NEVESHA to feel?</h1>
      <p>Choose the layout and learning style that feels right. You can change this any time in Settings.</p>
    </section>
    <section className="preset-grid" aria-label="Choose your experience">
      {EXPERIENCE_PRESETS.map(preset => <button key={preset.id} type="button" className={`preset-card ${selected === preset.id ? "preset-selected" : ""}`} onClick={() => setSelected(preset.id)} aria-pressed={selected === preset.id}>
        <span className="preset-top"><span className="preset-icon">{preset.icon}</span><span className="preset-radio">{selected === preset.id ? "✓" : ""}</span></span>
        <span className="preset-title">{preset.title}</span>
        <span className="preset-label">{preset.label}</span>
        <span className="preset-description">{preset.description}</span>
        <span className="preset-features">{preset.features.map(feature => <span key={feature}><i/> {feature}</span>)}</span>
      </button>)}
    </section>
    <footer className="experience-footer">
      <span>There’s no wrong choice. Every mode includes the same features.</span>
      <button className="experience-continue" onClick={() => onChoose(selected)}>Continue <ArrowRight size={16}/></button>
    </footer>
    <p className="experience-note">You can change your experience later. Your learning progress will stay yours.</p>
  </main>;
}

function PresetSettings({ current, onChoose, onClose }) {
  return <div className="settings-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="settings-dialog" role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <div className="settings-dialog-head"><div><span className="experience-eyebrow">PERSONALISE NEVESHA</span><h2 id="settings-title">Your experience</h2></div><button className="settings-close" onClick={onClose} aria-label="Close settings"><X size={18}/></button></div>
      <p className="settings-copy">Switch modes whenever you like. Your watchlist and learning progress won't be affected.</p>
      <div className="settings-preset-list">
        {EXPERIENCE_PRESETS.map(preset => <button key={preset.id} className={`settings-preset ${current === preset.id ? "active" : ""}`} onClick={() => onChoose(preset.id)}>
          <span className="settings-preset-icon">{preset.icon}</span><span><b>{preset.title}</b><small>{preset.description}</small></span><span className="settings-preset-check">{current === preset.id ? "SELECTED" : "CHOOSE"}</span>
        </button>)}
      </div>
    </section>
  </div>;
}

function App() {
  const { data: session, isPending } = authClient.useSession();
  const [experience, setExperience] = useState(() => localStorage.getItem("nevesha-experience-preset") || "");
  const [showSettings, setShowSettings] = useState(false);
  const chooseExperience = (preset) => {
    localStorage.setItem("nevesha-experience-preset", preset);
    setExperience(preset);
    setShowSettings(false);
  };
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

  if (isPending) return <div className="auth-loading"><img className="brand-image loading-brand-image" src="/nevesha-icon.png" alt="" /><p>Preparing your NEVESHA workspace…</p></div>;
  if (!session && !experience) return <ExperienceScreen onChoose={chooseExperience} />;
  if (!session) return <AuthScreen />;

  return <div className={`app-frame experience-${experience || "standard"}`}>
    {showSettings && <PresetSettings current={experience || "standard"} onChoose={chooseExperience} onClose={() => setShowSettings(false)} />}
    <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
      <a className="side-brand" href="/"><img className="brand-image side-brand-image" src="/nevesha-icon.png" alt="" /><span>NEVESHA</span></a>
      <div className="workspace-label">WORKSPACE <ChevronDown size={13}/></div>
      <nav className="side-nav">
        <a className="nav-link selected" href="#overview"><LayoutDashboard size={17}/> Overview</a>
        <a className="nav-link" href="#watchlist"><Star size={17}/> Watchlist</a>
        <a className="nav-link" href="#markets"><Globe2 size={17}/> Markets</a>
        <a className="nav-link" href="#movers"><TrendingUp size={17}/> Market movers</a>
      </nav>
      <div className="side-bottom">
        <div className="side-note"><span className="live-indicator"/> MARKET DATA <small>Source availability varies</small></div>
        <button className="nav-link settings-trigger" onClick={() => setShowSettings(true)}><Settings2 size={17}/> Settings</button>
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
