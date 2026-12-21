import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity, ArrowDownRight, ArrowUpRight, Bell, ChevronDown, CircleHelp, Globe2,
  LayoutDashboard, LogOut, LockKeyhole, Mail, Menu, Plus, Search, Settings2,
  Star, TrendingUp, X, ArrowRight, Eye, EyeOff, Fuel, MapPin, Coins
} from "lucide-react";
import { authClient } from "./auth-client.js";

const INDEXES = [
  { symbol: "^NSEI", name: "NIFTY 50", market: "NSE · INDIA" },
  { symbol: "^BSESN", name: "SENSEX", market: "BSE · INDIA" },
  { symbol: "^GSPC", name: "S&P 500", market: "NYSE · USA" },
  { symbol: "^IXIC", name: "NASDAQ", market: "NASDAQ · USA" },
  { symbol: "^FTSE", name: "FTSE 100", market: "LSE · UK" },
  { symbol: "^GDAXI", name: "DAX", market: "XETRA · GERMANY" },
  { symbol: "^N225", name: "NIKKEI 225", market: "TSE · JAPAN" },
  { symbol: "^HSI", name: "HANG SENG", market: "HKEX · HONG KONG" },
  { symbol: "^KS11", name: "KOSPI", market: "KRX · SOUTH KOREA" },
  { symbol: "^AXJO", name: "ASX 200", market: "ASX · AUSTRALIA" }
];
const DEFAULT_WATCHLIST = [];
const LEGACY_SEEDED_WATCHLIST = ["RELIANCE.NS", "TCS.NS", "HDFCBANK.NS", "INFY.NS", "ICICIBANK.NS", "SBIN.NS", "ITC.NS", "BHARTIARTL.NS", "AAPL", "MSFT", "NVDA", "AMZN"];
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


const PRACTICE_STOCKS = [
  { symbol: "NOVA", name: "Nova Energy", price: 250, change: 2.4 },
  { symbol: "MINT", name: "Mint Technologies", price: 420, change: -1.1 },
  { symbol: "ORBIT", name: "Orbit Motors", price: 180, change: 0.8 },
  { symbol: "PEAK", name: "Peak Foods", price: 95, change: -0.4 }
];

function FriendlyGuide() {
  const [balance, setBalance] = useState(() => Number(localStorage.getItem("nevesha-practice-cash") || 100000));
  const [holdings, setHoldings] = useState(() => JSON.parse(localStorage.getItem("nevesha-practice-holdings") || "{}"));
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([{ from: "robot", text: "Hi! I'm NEO, your NEVESHA guide. 👋 This is a safe practice space with fictional money. Ask me anything, or try your first sample share." }]);
  const [expression, setExpression] = useState("idle");
  const invested = PRACTICE_STOCKS.reduce((sum, stock) => sum + (holdings[stock.symbol] || 0) * stock.price, 0);

  useEffect(() => { localStorage.setItem("nevesha-practice-cash", String(balance)); }, [balance]);
  useEffect(() => { localStorage.setItem("nevesha-practice-holdings", JSON.stringify(holdings)); }, [holdings]);

  const replyTo = (raw) => {
    const text = raw.toLowerCase();
    if (text.includes("balance") || text.includes("money") || text.includes("cash")) return `Your practice wallet has ${money(balance)} available. You also have ${money(invested)} in fictional sample shares. Nothing here is real money.`;
    if (text.includes("risk")) return "Risk means an outcome is uncertain. A sample share can go up or down, and you could lose some or all of the amount used. This practice room helps you learn the words without risking real money.";
    if (text.includes("stock") || text.includes("share")) return "A share is a tiny unit of ownership in a company. In this demo, NOVA, MINT, ORBIT and PEAK are invented companies with made-up prices—not real listed stocks.";
    if (text.includes("buy") || text.includes("invest")) return "Choose a sample company below and tap Practice buy. I'll subtract its fictional price from your practice wallet. No real order is placed.";
    if (text.includes("sell")) return "In the practice holdings list, tap Sell 1 to return that sample share's fictional value to your practice wallet.";
    if (text.includes("hello") || text.includes("hi") || text.includes("hey")) return "Hey there! 😊 What would you like to explore—your wallet, sample shares, or a market word?";
    if (text.includes("help") || text.includes("what can")) return "I can explain simple market words, show your practice balance, and guide you through pretend buy/sell actions. Try the question buttons or explore the sample companies.";
    return "Good question! I can help with your practice wallet, sample shares, and beginner market words like stock, share and risk. Try asking one of those.";
  };

  const [chatBusy, setChatBusy] = useState(false);
  const ask = async (value = question) => {
    const clean = value.trim().slice(0, 700);
    if (!clean || chatBusy) return;
    setMessages(current => [...current, { from: "you", text: clean }]);
    setQuestion(""); setChatBusy(true); setExpression("thinking");
    try {
      const response = await fetch("/api/support/chat", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ message: clean }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "NEO is using the built-in help guide right now.");
      setMessages(current => [...current, { from: "robot", text: data.reply }]);
    } catch {
      setMessages(current => [...current, { from: "robot", text: replyTo(clean) + " (Built-in help is available; AI support may be temporarily unavailable.)" }]);
    } finally { setChatBusy(false); setExpression("happy"); window.setTimeout(() => setExpression("idle"), 900); }
  };

  const buy = (stock) => {
    if (balance < stock.price) {
      setMessages(current => [...current, { from: "robot", text: `You need ${money(stock.price - balance)} more practice cash for one ${stock.symbol} share. No worries—this is just a learning exercise.` }]);
      setExpression("thinking");
      return;
    }
    setBalance(current => current - stock.price);
    setHoldings(current => ({ ...current, [stock.symbol]: (current[stock.symbol] || 0) + 1 }));
    setMessages(current => [...current, { from: "robot", text: `Practice purchase complete: 1 ${stock.symbol} share for ${money(stock.price)}. Your practice cash is now ${money(balance - stock.price)}. This is fictional and does not place a real order. 🎉` }]);
    setExpression("happy");
    window.setTimeout(() => setExpression("idle"), 1100);
  };

  const sell = (stock) => {
    if (!(holdings[stock.symbol] > 0)) return;
    setBalance(current => current + stock.price);
    setHoldings(current => {
      const next = { ...current, [stock.symbol]: current[stock.symbol] - 1 };
      if (!next[stock.symbol]) delete next[stock.symbol];
      return next;
    });
    setMessages(current => [...current, { from: "robot", text: `Sold 1 practice ${stock.symbol} share and returned ${money(stock.price)} to your fictional wallet.` }]);
  };

  const reset = () => {
    setBalance(100000);
    setHoldings({});
    setMessages([{ from: "robot", text: "Practice wallet reset! Your fictional ₹1,00,000 is ready for a fresh learning session." }]);
    setExpression("happy");
  };

  return <section className="neo-guide" aria-label="NEO practice guide">
    <div className="neo-header">
      <div className="neo-identity">
        <div className={`neo-bot-face ${expression}`} aria-label="Animated NEO robot">
          <span className="neo-antenna"/><span className="neo-eye neo-eye-left"/><span className="neo-eye neo-eye-right"/><span className="neo-mouth"/>
        </div>
        <div><span className="neo-kicker">YOUR LEARNING COMPANION</span><h2>Meet NEO<span>.</span></h2><p>Here to make the markets feel a little less complicated.</p></div>
      </div>
      <span className="neo-mode-pill">TEXT ONLY · PRACTICE MODE</span>
    </div>
    <div className="neo-grid">
      <div className="neo-chat-card">
        <div className="neo-chat-title"><span>CHAT WITH NEO</span><span className="neo-online"><i/> READY TO HELP</span></div>
        <div className="neo-messages" aria-live="polite">
          {messages.map((message, index) => <div key={index} className={`neo-message ${message.from}`}><span>{message.from === "robot" ? "NEO" : "YOU"}</span><p>{message.text}</p></div>)}
        </div>
        <div className="neo-prompts">
          {["What is a stock?", "Explain risk", "Show my balance"].map(prompt => <button key={prompt} onClick={() => ask(prompt)}>{prompt}</button>)}
        </div>
        <form className="neo-compose" onSubmit={event => { event.preventDefault(); ask(); }}><input value={question} onChange={event => setQuestion(event.target.value)} placeholder="Ask NEO a question…" aria-label="Ask NEO a question"/><button type="submit" disabled={!question.trim() || chatBusy}>{chatBusy ? "Thinking…" : "Send"} <ArrowRight size={14}/></button></form>
      </div>
      <div className="neo-wallet-card">
        <div className="neo-wallet-top"><span>YOUR PRACTICE WALLET</span><span>FICTIONAL</span></div>
        <strong>{money(balance)}</strong>
        <p>Available practice cash</p>
        <div className="neo-wallet-stats"><div><small>IN SAMPLE SHARES</small><b>{money(invested)}</b></div><div><small>TOTAL PRACTICE VALUE</small><b>{money(balance + invested)}</b></div></div>
        <div className="neo-wallet-note">This is pretend money for learning. It has no cash value.</div>
        <button className="neo-reset" onClick={reset}>Reset practice wallet</button>
      </div>
    </div>
    <div className="neo-samples-head"><div><span className="neo-kicker">A SAFE PLACE TO EXPERIMENT</span><h3>Sample companies</h3></div><p>Invented names · Made-up prices · Not real market data</p></div>
    <div className="neo-stock-grid">
      {PRACTICE_STOCKS.map(stock => <article className="neo-stock" key={stock.symbol}>
        <div><b>{stock.symbol}</b><small>{stock.name}</small></div><strong>{money(stock.price)}</strong><span className={stock.change >= 0 ? "up" : "down"}>{stock.change > 0 ? "+" : ""}{stock.change.toFixed(1)}% sample move</span>
        <button onClick={() => buy(stock)}>Practice buy · 1 share</button>
        {(holdings[stock.symbol] || 0) > 0 && <div className="neo-holding"><span>You own {holdings[stock.symbol]}</span><button onClick={() => sell(stock)}>Sell 1</button></div>}
      </article>)}
    </div>
    <p className="neo-disclaimer">NEO is an educational guide, not a financial adviser. Practice activity stays in this browser and never reaches an exchange.</p>
  </section>;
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
  const [commodities, setCommodities] = useState([]);
  const [dailyPrices, setDailyPrices] = useState(null);
  const [dailyCity, setDailyCity] = useState("Hyderabad");
  const [dailyLoading, setDailyLoading] = useState(false);
  const [dailyError, setDailyError] = useState("");
  const [usdInr, setUsdInr] = useState(null);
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
  const [activeView, setActiveView] = useState("overview");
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
      const commodityData = await Promise.all([{symbol:"GC=F",name:"Gold futures",market:"GLOBAL · USD / TROY OZ"},{symbol:"SI=F",name:"Silver futures",market:"GLOBAL · USD / TROY OZ"}].map(async item => { try { return { ...item, quote: await getQuote(item.symbol) }; } catch { return { ...item, quote: null }; } }));
      setCommodities(commodityData);
      try { const fx = await getQuote("USDINR=X"); setUsdInr(fx.price); } catch { setUsdInr(null); }
      const storedSymbols = JSON.parse(localStorage.getItem("nevesha-watchlist") || "[]");
      const migrated = localStorage.getItem("nevesha-watchlist-cleanup-v1") === "1";
      const savedSymbols = migrated ? storedSymbols : storedSymbols.filter(symbol => !LEGACY_SEEDED_WATCHLIST.includes(symbol));
      localStorage.setItem("nevesha-watchlist-cleanup-v1", "1");
      const symbols = [...new Set([...DEFAULT_WATCHLIST, ...savedSymbols])].slice(0, 20);
      localStorage.setItem("nevesha-watchlist", JSON.stringify(symbols));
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

  const loadDailyPrices = useCallback(async (city = dailyCity) => {
    setDailyLoading(true); setDailyError("");
    try {
      const response = await fetch(`/api/daily-prices?city=${encodeURIComponent(city)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Daily prices are unavailable.");
      setDailyPrices(data);
    } catch (err) { setDailyError(err.message || "Could not load daily prices."); }
    finally { setDailyLoading(false); }
  }, [dailyCity]);

  useEffect(() => {
    if (activeView !== "daily-prices") return;
    loadDailyPrices();
    const timer = setInterval(() => loadDailyPrices(), 10 * 60 * 1000);
    return () => clearInterval(timer);
  }, [activeView, loadDailyPrices]);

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
  const visibleIndexes = activeView === "markets" ? indexes : indexes.slice(0, 4);
  const viewTitles = { overview: "Market overview", watchlist: "Your watchlist", markets: "Global markets", movers: "Market movers", commodities: "Commodities", "daily-prices": "Daily prices" };

  if (isPending) return <div className="auth-loading"><img className="brand-image loading-brand-image" src="/nevesha-icon.png" alt="" /><p>Preparing your NEVESHA workspace…</p></div>;
  if (!session && !experience) return <ExperienceScreen onChoose={chooseExperience} />;
  if (!session) return <AuthScreen />;

  return <div className={`app-frame experience-${experience || "standard"} view-${activeView}`}>
    {showSettings && <PresetSettings current={experience || "standard"} onChoose={chooseExperience} onClose={() => setShowSettings(false)} />}
    <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
      <a className="side-brand" href="/"><img className="brand-image side-brand-image" src="/nevesha-icon.png" alt="" /><span>NEVESHA</span></a>
      <div className="workspace-label">WORKSPACE <ChevronDown size={13}/></div>
      <nav className="side-nav">
        {[{id:"overview",label:"Overview",icon:LayoutDashboard},{id:"watchlist",label:"Watchlist",icon:Star},{id:"markets",label:"Markets",icon:Globe2},{id:"movers",label:"Market movers",icon:TrendingUp},{id:"commodities",label:"Commodities",icon:Activity},{id:"daily-prices",label:"Daily prices",icon:Fuel}].map(item => { const Icon=item.icon; return <button key={item.id} type="button" className={`nav-link ${activeView===item.id?"selected":""}`} onClick={() => { setActiveView(item.id); setMobileNav(false); }}><Icon size={17}/>{item.label}</button>; })}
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
        <div className="breadcrumb">Workspace <span>/</span> <b>{viewTitles[activeView]}</b></div>
        <div className="top-actions">
          <div className="market-status"><i/> MARKET DATA</div>
          <button className="icon-button" aria-label="Notifications"><Bell size={17}/></button>
          <button className="top-avatar">{(session?.user?.name || "G").slice(0,1).toUpperCase()}</button>
        </div>
      </header>

      {experience === "simple" && activeView === "overview" && <FriendlyGuide/>}
      <div className="dashboard-content" id="overview">
        <section className="welcome-row">
          <div><p className="eyebrow">NEVESHA / MARKET INTELLIGENCE</p><h1>{viewTitles[activeView]}<span>.</span></h1><p className="subheading">{activeView==="watchlist"?"Keep the companies you follow in one focused place.":activeView==="markets"?"A wider view of benchmark indices across major exchanges.":activeView==="movers"?"See which saved symbols are moving the most today.":activeView==="commodities"?"Explore global metal benchmarks and material pricing context.":activeView==="daily-prices"?"Everyday fuel and material prices, with city and source details.":"A clear snapshot of the markets, without the noise."}</p></div>
          <button className="refresh-button" onClick={() => activeView === "daily-prices" ? loadDailyPrices() : loadMarket()} disabled={activeView === "daily-prices" ? dailyLoading : refreshing}><Activity size={15} className={(activeView === "daily-prices" ? dailyLoading : refreshing) ? "spin" : ""}/>{(activeView === "daily-prices" ? dailyLoading : refreshing) ? "Refreshing" : "Refresh data"}</button>
        </section>

        {(activeView === "overview" || activeView === "markets") && <section className="market-board" id="markets">
          <div className="market-board-head"><div><p className="eyebrow">{activeView === "markets" ? "GLOBAL BENCHMARKS" : "KEY BENCHMARKS"}</p><h2>{activeView === "markets" ? "Indices around the world" : "Market pulse"}</h2></div><span>{activeView === "markets" ? "10 exchanges" : "A quick read on major indices"}</span></div>
          <div className="market-table-wrap"><table className="market-table"><thead><tr><th>INDEX</th><th>EXCHANGE</th><th>LAST VALUE</th><th>DAY CHANGE</th><th>DETAIL</th></tr></thead><tbody>
            {visibleIndexes.map(item => <tr key={item.symbol} onClick={() => { setActiveSymbol(item.symbol); setActiveView("overview"); }}><td><b>{item.name}</b><small>{item.market.split("·")[1]?.trim() || item.market}</small></td><td>{item.market.split("·")[0]?.trim() || "GLOBAL"}</td><td className="market-last">{item.quote ? item.quote.price.toLocaleString("en-IN", { maximumFractionDigits: 2 }) : "—"} <small>{item.quote?.currency || ""}</small></td><td>{item.quote ? <Change value={item.quote.changePercent}/> : <span className="muted">Unavailable</span>}</td><td><button className="market-detail-link" onClick={event => { event.stopPropagation(); setActiveSymbol(item.symbol); setActiveView("overview"); }}>View chart <ArrowRight size={13}/></button></td></tr>)}
          </tbody></table></div>
        </section>}


        {activeView === "daily-prices" && <section className="daily-prices-page">
          <div className="daily-toolbar">
            <div><p className="eyebrow">EVERYDAY PRICE TRACKER</p><h2>Fuel, metals & raw materials</h2><p>Local retail rates and global commodity benchmarks, kept separate so units are clear.</p></div>
            <label className="daily-city-picker"><MapPin size={15}/><span>LOCATION</span><select value={dailyCity} onChange={event => setDailyCity(event.target.value)}><option>Hyderabad</option><option>Delhi</option><option>Mumbai</option><option>Bengaluru</option><option>Chennai</option><option>Kolkata</option><option>Pune</option><option>Ahmedabad</option></select></label>
          </div>
          {dailyError && <div className="notice-bar">{dailyError}</div>}
          <section className="daily-group">
            <div className="daily-group-heading"><div><span className="daily-group-number">01</span><div><p className="eyebrow">AT THE PUMP</p><h3>Fuel prices</h3></div></div><span>₹ / litre · {dailyPrices?.city || dailyCity}</span></div>
            <div className="daily-price-grid">
              {["petrol","diesel"].map(fuel => { const item=dailyPrices?.fuel?.[fuel]; return <article className="daily-price-card" key={fuel}><div className="daily-card-top"><span className="daily-card-icon"><Fuel size={17}/></span><span className="daily-tag">RETAIL · INDIA</span></div><p>{fuel === "petrol" ? "Petrol" : "Diesel"}</p><strong>{item?.price != null ? `₹${Number(item.price).toFixed(2)}` : "—"}</strong><small>per litre</small><div className="daily-card-foot">{item ? `Daily city rate · ${dailyPrices?.city}` : dailyLoading ? "Fetching verified city rate…" : dailyPrices?.providerStatus?.fuel || "Waiting for provider data"}</div></article>; })}
            </div>
          </section>
          <section className="daily-group">
            <div className="daily-group-heading"><div><span className="daily-group-number">02</span><div><p className="eyebrow">PRECIOUS METALS</p><h3>Gold & silver</h3></div></div><span>India indicative rates · not city retail</span></div>
            <div className="daily-price-grid">
              <article className="daily-price-card metal-card"><div className="daily-card-top"><span className="daily-card-icon"><Coins size={17}/></span><span className="daily-tag">INDIA INDICATIVE</span></div><p>Gold · 24 karat</p><strong>{dailyLoading && !dailyPrices ? "Loading…" : dailyPrices?.gold?.price != null ? `₹${Number(dailyPrices.gold.price).toLocaleString("en-IN",{maximumFractionDigits:2})}` : "—"}</strong><small>per gram · 24K</small><div className="daily-karat-row"><span>22K <b>{dailyPrices?.gold?.details?.price_22k != null ? `₹${Number(dailyPrices.gold.details.price_22k).toLocaleString("en-IN")}/g` : "—"}</b></span><span>18K <b>{dailyPrices?.gold?.details?.price_18k != null ? `₹${Number(dailyPrices.gold.details.price_18k).toLocaleString("en-IN")}/g` : "—"}</b></span></div></article>
              <article className="daily-price-card metal-card"><div className="daily-card-top"><span className="daily-card-icon"><Coins size={17}/></span><span className="daily-tag">INDIA INDICATIVE</span></div><p>Silver</p><strong>{dailyLoading && !dailyPrices ? "Loading…" : dailyPrices?.silver?.price != null ? `₹${Number(dailyPrices.silver.price).toLocaleString("en-IN",{maximumFractionDigits:2})}` : "—"}</strong><small>{dailyPrices?.silver?.unit?.replaceAll("_"," ") || "unit unavailable"}</small><div className="daily-card-foot">{dailyPrices?.metalsDate ? `Bhavflow indicative · ${dailyPrices.metalsDate} · CC BY 4.0` : dailyPrices?.providerStatus?.silver || "Waiting for rate source"}</div></article>
            </div>
          </section>
          <section className="daily-group">
            <div className="daily-group-heading"><div><span className="daily-group-number">03</span><div><p className="eyebrow">GLOBAL RAW MATERIALS</p><h3>Industrial benchmarks</h3></div></div><span>International futures · USD</span></div>
            <div className="daily-benchmark-table"><div className="daily-benchmark-head"><span>MATERIAL</span><span>REFERENCE</span><span>LAST PRICE</span><span>UNIT</span></div>
              {(dailyPrices?.benchmarks || [{name:"Iron ore",category:"62% Fe · global benchmark",unit:"USD / dry metric ton"},{name:"Copper",category:"COMEX futures",unit:"USD / lb"},{name:"Crude oil",category:"WTI futures",unit:"USD / barrel"}]).map(item => <div className="daily-benchmark-row" key={item.name}><b>{item.name}</b><span>{item.category}</span><strong>{item.quote ? `${item.quote.currency} ${Number(item.quote.price).toLocaleString("en-US",{maximumFractionDigits:2})}` : "Unavailable"}</strong><small>{item.unit}</small></div>)}
            </div>
          </section>
          <div className="daily-data-note"><span>DATA & FRESHNESS</span><p>Fuel: PPAC metro table via India Petroleum API, currently covering Delhi, Mumbai, Chennai and Kolkata only; Hyderabad fuel is not available from this feed. Gold and silver: Bhavflow national indicative rates, not Hyderabad jeweller quotes; excludes GST and making charges (CC BY 4.0). Industrial benchmarks: Yahoo Finance futures data and may be delayed. A dash means no verified quote is available; NEVESHA never invents prices.</p><div><a href="https://ppac.gov.in/" target="_blank" rel="noreferrer">PPAC ↗</a><a href="https://www.iocl.com/petrol-diesel-price" target="_blank" rel="noreferrer">IndianOil city prices ↗</a><a href="https://bhavflow.com/data/" target="_blank" rel="noreferrer">Bhavflow data · CC BY 4.0 ↗</a><a href="https://finance.yahoo.com/" target="_blank" rel="noreferrer">Yahoo Finance ↗</a></div>{dailyPrices?.providerStatus && <div className="daily-provider-status">{Object.entries(dailyPrices.providerStatus).map(([name,status]) => <span key={name}><i className={status === "ok" ? "provider-ok" : "provider-off"}/>{name.replace(/([A-Z])/g," $1")}: {status}</span>)}</div>}{dailyPrices?.fetchedAt && <small>NEVESHA checked {new Date(dailyPrices.fetchedAt).toLocaleString("en-IN")}</small>}</div>
        </section>}

        {activeView === "commodities" && <section className="commodity-section" id="commodities"><div className="commodity-heading"><div><p className="eyebrow">GLOBAL COMMODITIES</p><h2>Precious metals & materials</h2></div><span>Market-linked futures · USD</span></div><div className="commodity-grid">{commodities.map(item => <article className="commodity-card" key={item.symbol}><div><span>{item.name}</span><small>{item.market}</small></div><strong>{item.quote ? item.quote.price.toLocaleString("en-US",{maximumFractionDigits:2}) : "—"}</strong><div>{item.quote ? <Change value={item.quote.changePercent}/> : <span className="muted">Quote unavailable</span>}<small>{item.quote?.currency || "USD"}{usdInr && item.quote ? ` · ≈ ₹${(item.quote.price * usdInr).toLocaleString("en-IN",{maximumFractionDigits:0})}/oz` : ""}</small></div></article>)}<article className="commodity-card diamond-card"><div><span>Diamonds</span><small>GLOBAL · PRICE GUIDANCE</small></div><strong>Price varies</strong><p>No single live spot price. Valuation depends on cut, colour, clarity, carat, certification and market.</p><a href="https://www.gia.edu/diamond-quality-factor" target="_blank" rel="noreferrer">Understand diamond grading ↗</a></article></div><p className="commodity-footnote">Gold and silver futures are indicative global benchmarks, not local jewellery retail prices. Quotes may be delayed. Diamond values are not represented as live exchange prices.</p></section>}

        {(activeView === "overview" || activeView === "watchlist" || activeView === "movers") && <section className="content-grid">
          {activeView === "overview" && <div className="panel chart-panel">
            <div className="panel-header"><div><p className="eyebrow">MARKET EXPLORER</p><h2>Price movement</h2></div><div className="chart-symbol">{activeQuote?.shortName || activeSymbol}</div></div>
            <div className="stock-search"><Search size={16}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search stocks, companies or symbols…" aria-label="Search stocks"/>{search && <button onClick={() => setSearch("")} aria-label="Clear search"><X size={15}/></button>}
              {search.length >= 2 && <div className="search-results">{searching && <div className="search-hint">Searching markets…</div>}{!searching && results.length === 0 && <div className="search-hint">No matching securities found.</div>}{results.map(result => <button key={result.symbol} onClick={() => { setActiveSymbol(result.symbol); setSearch(""); setResults([]); }}><span><b>{result.symbol}</b><small>{result.name} · {result.exchange}</small></span><Plus size={16} onClick={e => { e.stopPropagation(); addToWatchlist(result.symbol); }}/></button>)}</div>}
            </div>
            <div className="quote-heading"><div><div className="quote-price">{activeQuote ? money(activeQuote.price, activeQuote.currency) : "—"}</div><div className="quote-change">{activeQuote ? <><Change value={activeQuote.changePercent}/><span>vs previous close</span></> : <span>Market quote unavailable</span>}</div></div><button className="watch-add" onClick={() => addToWatchlist(activeSymbol)}><Plus size={15}/> Add to watchlist</button></div>
            <div className="chart-wrap"><PriceChart points={chartPoints} positive={positive}/></div>
            <div className="chart-axis"><span>OPEN</span><span>INTRADAY</span><span>LATEST</span></div>
            <div className="chart-stats"><div><small>PREVIOUS CLOSE</small><b>{activeQuote ? money(activeQuote.previousClose, activeQuote.currency) : "—"}</b></div><div><small>DAY HIGH</small><b>{activeQuote ? money(activeQuote.dayHigh, activeQuote.currency) : "—"}</b></div><div><small>DAY LOW</small><b>{activeQuote ? money(activeQuote.dayLow, activeQuote.currency) : "—"}</b></div><div><small>VOLUME</small><b>{compact(activeQuote?.volume)}</b></div></div>
            <div className="chart-disclaimer">Intraday snapshots · Data supplied by Yahoo Finance. Availability and delay vary by exchange.</div>
          </div>}

          <div className="right-column">
            {activeView === "watchlist" && <section className="panel watch-panel" id="watchlist">
              <div className="panel-header"><div><p className="eyebrow">YOUR TRACKER</p><h2>Watchlist</h2></div><span className="count-pill">{watchlist.length} / 20</span></div>
              <div className="stock-search watch-search"><Search size={16}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Find a company or ticker to add…" aria-label="Search stocks to add"/>{search && <button onClick={() => setSearch("")} aria-label="Clear search"><X size={15}/></button>}{search.length >= 2 && <div className="search-results">{searching && <div className="search-hint">Searching markets…</div>}{!searching && results.length === 0 && <div className="search-hint">No matching securities found.</div>}{results.map(result => <button key={result.symbol} onClick={() => { setActiveSymbol(result.symbol); setActiveView("overview"); setSearch(""); setResults([]); }}><span><b>{result.symbol}</b><small>{result.name} · {result.exchange}</small></span><Plus size={16} onClick={e => { e.stopPropagation(); addToWatchlist(result.symbol); }}/></button>)}</div>}</div>
              {loading && watchlist.length === 0 ? <div className="table-empty">Your watchlist is empty. Search above to add your first company.</div> : watchlist.length === 0 ? <div className="table-empty">Search for a company to add your first stock.</div> : <div className="watch-list">{watchlist.map(item => <div className="watch-row" key={item.symbol}><button className="watch-name" onClick={() => { setActiveSymbol(item.symbol); setActiveView("overview"); }}><b>{item.symbol.replace(".NS","")}</b><small>{item.shortName || (item.symbol.endsWith(".NS") ? "NSE · INDIA" : item.symbol)}</small></button><div className="watch-value"><b>{item.unavailable ? "—" : money(item.price, item.currency)}</b>{item.unavailable ? <small>Unavailable</small> : <Change value={item.changePercent}/>}</div><button className="remove-watch" onClick={() => removeFromWatchlist(item.symbol)} aria-label={`Remove ${item.symbol}`}><X size={13}/></button></div>)}</div>}
              <div className="watch-foot"><span>Saved in this browser</span><button onClick={() => document.querySelector(".stock-search input")?.focus()}>Find a stock <ArrowUpRight size={13}/></button></div>
            </section>}

            { (activeView === "overview" || activeView === "movers") && <section className="panel movers-panel" id="movers">
              <div className="panel-header"><div><p className="eyebrow">WATCHLIST SNAPSHOT</p><h2>Top movers</h2></div><TrendingUp size={18} className="panel-icon"/></div>
              {movers.length ? (activeView === "movers" ? movers.slice(0,20) : movers.slice(0,4)).map(item => <div className="mover-row" key={item.symbol}><span className="mover-rank">{String(movers.indexOf(item)+1).padStart(2,"0")}</span><span className="mover-symbol">{item.symbol.replace(".NS","")}</span><Change value={item.changePercent}/></div>) : <div className="table-empty">Mover data will appear when quotes are available.</div>}
              <p className="movers-caption">Based on your saved watchlist, not the entire exchange.</p>
            </section>}
          </div>
        </section>}

        {error && <div className="notice-bar"><CircleHelp size={15}/>{error}</div>}
        <footer className="dashboard-footer"><span>NEVESHA <i>·</i> MARKET INTELLIGENCE</span><span>{lastUpdated ? `UPDATED ${lastUpdated.toLocaleTimeString()}` : "WAITING FOR DATA"} <i>·</i> DATA MAY BE DELAYED</span></footer>
      </div>
    </main>
  </div>;
}

export default App;
