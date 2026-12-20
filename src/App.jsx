import { useEffect, useState } from "react";
import { authClient } from "./auth-client.js";

const initialStatus = {
  api: "checking",
  database: "checking",
  schemaReady: false,
  googleOAuthReady: false
};

function StatusPill({ value }) {
  const label = value === "connected" || value === "online"
    ? "Connected"
    : value === "checking"
      ? "Checking"
      : value === "not_configured"
        ? "Needs setup"
        : "Unavailable";

  return <span className={`status-pill ${value}`}><i />{label}</span>;
}

function AuthPanel({ googleOAuthReady }) {
  const { data: session, isPending } = authClient.useSession();
  const [mode, setMode] = useState("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");

    try {
      const result = mode === "signup"
        ? await authClient.signUp.email({ name: name.trim(), email: email.trim(), password })
        : await authClient.signIn.email({ email: email.trim(), password });

      if (result.error) throw new Error(result.error.message || "Authentication failed.");
      setPassword("");
      setNotice(mode === "signup" ? "Your NEVESHA account is ready." : "You're signed in.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleSignIn() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await authClient.signIn.social({ provider: "google", callbackURL: "/" });
      if (result?.error) throw new Error(result.error.message || "Google sign-in could not start.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in could not start.");
      setBusy(false);
    }
  }

  async function handleSignOut() {
    setError("");
    setNotice("");
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error(result.error.message || "Sign out failed.");
      setNotice("You have been signed out.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign out failed.");
    }
  }

  return (
    <section className="auth-panel" aria-labelledby="account-title">
      <div className="auth-heading">
        <div>
          <p className="eyebrow">YOUR WORKSPACE</p>
          <h2 id="account-title">Account access</h2>
        </div>
        <span className="auth-provider">POWERED BY BETTER AUTH</span>
      </div>

      {isPending ? (
        <p className="auth-muted">Checking your session…</p>
      ) : session?.user ? (
        <div className="signed-in">
          <div className="avatar-mark">{(session.user.name || session.user.email || "N").slice(0, 1).toUpperCase()}</div>
          <div className="signed-in-copy">
            <strong>Welcome, {session.user.name || "investor"}.</strong>
            <span>{session.user.email}</span>
          </div>
          <button className="secondary-button" type="button" onClick={handleSignOut}>Sign out</button>
        </div>
      ) : (
        <>
          <p className="auth-muted">
            {mode === "signup" ? "Create an account to keep your watchlists and simulated portfolio." : "Sign in to access your personal market workspace."}
          </p>
          <button className="google-button" type="button" onClick={handleGoogleSignIn} disabled={!googleOAuthReady || busy}>
            <span className="google-g" aria-hidden="true">G</span>
            {busy ? "Connecting…" : "Continue with Google"}
          </button>
          {!googleOAuthReady && <p className="google-hint">Google sign-in is ready in the code. Add the Google OAuth keys in Render to activate it.</p>}
          <div className="auth-divider"><span>OR USE EMAIL</span></div>
          <form className="auth-form" onSubmit={handleSubmit}>
            {mode === "signup" && (
              <label>
                <span>DISPLAY NAME</span>
                <input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" required maxLength={80} />
              </label>
            )}
            <label>
              <span>EMAIL ADDRESS</span>
              <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" required />
            </label>
            <label>
              <span>PASSWORD</span>
              <input type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" minLength={8} maxLength={128} required />
            </label>
            {error && <p className="auth-message error-message" role="alert">{error}</p>}
            {notice && <p className="auth-message success-message" role="status">{notice}</p>}
            <button className="primary-button" type="submit" disabled={busy}>
              {busy ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}
            </button>
          </form>
          <button
            className="mode-switch"
            type="button"
            onClick={() => {
              setMode(mode === "signup" ? "signin" : "signup");
              setError("");
              setNotice("");
            }}
          >
            {mode === "signup" ? "Already have an account? Sign in" : "New to NEVESHA? Create an account"}
          </button>
        </>
      )}
      {error && session?.user && <p className="auth-message error-message" role="alert">{error}</p>}
      {notice && session?.user && <p className="auth-message success-message" role="status">{notice}</p>}
    </section>
  );
}

export default function App() {
  const [status, setStatus] = useState(initialStatus);
  const [checkedAt, setCheckedAt] = useState("");

  useEffect(() => {
    let active = true;

    async function checkStatus() {
      try {
        const response = await fetch("/api/status", { headers: { Accept: "application/json" } });
        const data = await response.json();
        if (!active) return;

        setStatus({
          api: data.api === "online" ? "online" : "unavailable",
          database: data.database ?? "unavailable",
          schemaReady: Boolean(data.schemaReady),
          googleOAuthReady: Boolean(data.googleOAuthReady)
        });
        setCheckedAt(new Date().toLocaleTimeString());
      } catch {
        if (!active) return;
        setStatus({ ...initialStatus, api: "unavailable", database: "unavailable" });
      }
    }

    checkStatus();
    const timer = window.setInterval(checkStatus, 15000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="NEVESHA home">
          <span className="brand-mark">N</span>
          <span>NEVESHA</span>
        </a>
        <div className="topbar-right"><span className="market-dot" /> CLOUD EDITION</div>
      </header>

      <section className="hero">
        <p className="eyebrow">MARKET INTELLIGENCE PLATFORM</p>
        <h1>A clearer view<br /><em>of every market move.</em></h1>
        <p className="intro">
          Your market workspace is taking shape. The cloud services below show
          whether the application and its database are connected.
        </p>
      </section>

      <section className="connection-panel" aria-labelledby="connection-title">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">INFRASTRUCTURE</p>
            <h2 id="connection-title">Connection status</h2>
          </div>
          <span className="refresh-label">AUTO-CHECK · 15 SEC</span>
        </div>

        <div className="service-row">
          <div className="service-icon render-icon">R</div>
          <div className="service-copy">
            <strong>Application server</strong>
            <span>NEVESHA API · Render</span>
          </div>
          <StatusPill value={status.api} />
        </div>

        <div className="service-row">
          <div className="service-icon neon-icon">N</div>
          <div className="service-copy">
            <strong>Database</strong>
            <span>PostgreSQL · Neon</span>
          </div>
          <StatusPill value={status.database} />
        </div>

        <div className="panel-foot">
          <span>{status.schemaReady ? "Database tables are ready." : "Database schema is waiting for a successful connection."}</span>
          <span>{checkedAt ? `LAST CHECK · ${checkedAt}` : "WAITING FOR FIRST CHECK"}</span>
        </div>
      </section>

      <AuthPanel googleOAuthReady={status.googleOAuthReady} />

      <footer className="footer">
        <span>NEVESHA <span className="muted">/ BUILDING THE FOUNDATION</span></span>
        <span>MARKET DATA WILL BE LABELLED BY SOURCE AND DELAY</span>
      </footer>
    </main>
  );
}
